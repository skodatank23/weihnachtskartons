# Zerlegt die Gemini-Bildbögen (gemini-bilder/bogen-XX.png) in Einzelbilder je Artikel.
# Ergebnis: gemini-bilder/einzeln/<schluessel>.jpg (1400px) + _t.jpg (480px) und gemini-bilder/pruefung-XX.jpg zum Durchsehen.
# Aufruf: python tools/gemini_zerschneiden.py [bogen-nummern ...]
import json, os, re, sys, unicodedata
from PIL import Image, ImageDraw, ImageFont, ImageStat

ROOT = os.path.join(os.path.dirname(__file__), '..', 'gemini-bilder')
PAPER = (243, 238, 229)
SIZE, THUMB, FILL = 1400, 480, 0.80

def key(name):            # wie shopKey() in api.php / einkauf.js
    k = name.strip().lower()
    for a, b in {'ä': 'a', 'ö': 'o', 'ü': 'u', 'ß': 'ss'}.items(): k = k.replace(a, b)
    k = unicodedata.normalize('NFD', k); k = ''.join(c for c in k if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', '-', k).strip('-')

def bg_of(img):           # Hintergrund aus den Bildrändern schätzen
    w, h = img.size; e = max(4, w // 40)
    strips = [img.crop((0, 0, w, e)), img.crop((0, h - e, w, h)), img.crop((0, 0, e, h)), img.crop((w - e, 0, w, h))]
    meds = [ImageStat.Stat(s).median for s in strips]
    return tuple(sorted(m[i] for m in meds)[len(meds) // 2] for i in range(3))

def to_paper(img, bg):    # Farbstich so verschieben, dass der Hintergrund genau die App-Papierfarbe hat
    lut = []
    for c in range(3):
        f = PAPER[c] / max(1, bg[c])
        lut += [min(255, int(v * f + 0.5)) for v in range(256)]
    return img.point(lut)

def erase_grid_lines(img):
    """Feine weiße Trennlinien, die Gemini manchmal zieht: Spalten/Zeilen, die zu großen Teilen fast weiß sind, mit Papierfarbe übermalen."""
    import numpy as np
    a = np.asarray(img).copy()
    white = a.min(axis=2) > 248
    for axis in (0, 1):                       # 0: Spalten prüfen, 1: Zeilen prüfen
        frac = white.mean(axis=axis)
        for i in np.where(frac > 0.45)[0]:
            lo, hi = max(0, i - 3), i + 4
            if axis == 0: a[:, lo:hi] = PAPER
            else: a[lo:hi, :] = PAPER
    return Image.fromarray(a)

def object_box(cell, bg, thr=22):
    diff = Image.new('L', cell.size)
    px, dp = cell.load(), diff.load()
    for y in range(cell.height):
        for x in range(cell.width):
            r, g, b = px[x, y]
            dp[x, y] = 255 if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) > thr else 0
    return diff.getbbox()

def main(only):
    sheets = json.load(open(os.path.join(ROOT, 'boegen.json'), encoding='utf-8'))
    out = os.path.join(ROOT, 'einzeln'); os.makedirs(out, exist_ok=True)
    font = ImageFont.truetype('arialbd.ttf', 22)
    for k, sh in enumerate(sheets, 1):
        if only and k not in only: continue
        src = next((os.path.join(ROOT, sh['file'][:-4] + ext) for ext in ('.png', '.jpg', '.jpeg', '.webp')
                    if os.path.exists(os.path.join(ROOT, sh['file'][:-4] + ext))), None)
        if not src: print(f'Bogen {k:02d}: fehlt noch'); continue
        img = Image.open(src).convert('RGB')
        bg = bg_of(img); img = erase_grid_lines(to_paper(img, bg))
        cw, ch = img.width / sh['cols'], img.height / sh['rows']
        sheet = Image.new('RGB', (sh['cols'] * 300, sh['rows'] * 300 + 0), 'white'); d = ImageDraw.Draw(sheet)
        for i, name in enumerate(sh['items']):
            r, c = divmod(i, sh['cols'])
            ins = 0.035                      # Rand weglassen: manche Bögen haben feine Trennlinien zwischen den Feldern
            cell = img.crop((int((c + ins) * cw), int((r + ins) * ch), int((c + 1 - ins) * cw), int((r + 1 - ins) * ch)))
            small = cell.copy(); small.thumbnail((200, 200))
            box = object_box(small, PAPER)
            if box:
                sx, sy = cell.width / small.width, cell.height / small.height
                pad = 14
                box = (max(0, int((box[0] - pad) * sx)), max(0, int((box[1] - pad) * sy)), min(cell.width, int((box[2] + pad) * sx)), min(cell.height, int((box[3] + pad) * sy)))
                cell = cell.crop(box)
            s = min(SIZE * FILL / cell.width, SIZE * FILL / cell.height)
            obj = cell.resize((max(1, int(cell.width * s)), max(1, int(cell.height * s))), Image.LANCZOS)
            canvas = Image.new('RGB', (SIZE, SIZE), PAPER)
            # Ränder weich in die Papierfarbe übergehen lassen, damit kein Kästchen um den Artikel sichtbar ist
            from PIL import ImageFilter
            fe = max(8, min(obj.size) // 12)
            mask = Image.new('L', obj.size, 0); ImageDraw.Draw(mask).rectangle([fe, fe, obj.width - fe, obj.height - fe], fill=255)
            mask = mask.filter(ImageFilter.GaussianBlur(fe / 2))
            canvas.paste(obj, ((SIZE - obj.width) // 2, (SIZE - obj.height) // 2), mask)
            base = os.path.join(out, key(name))
            canvas.save(base + '.jpg', 'JPEG', quality=86, optimize=True)
            t = canvas.copy(); t.thumbnail((THUMB, THUMB), Image.LANCZOS); t.save(base + '_t.jpg', 'JPEG', quality=80, optimize=True)
            p = canvas.copy(); p.thumbnail((294, 294)); sheet.paste(p, (c * 300 + 3, r * 300 + 3))
            d.text((c * 300 + 8, r * 300 + 270), name, fill='black', font=font)
        sheet.save(os.path.join(ROOT, f'pruefung-{k:02d}.jpg'), quality=80)
        print(f'Bogen {k:02d}: {len(sh["items"])} Bilder')

if __name__ == '__main__':
    main({int(a) for a in sys.argv[1:]})
