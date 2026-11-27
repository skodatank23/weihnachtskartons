# Stellt Fotos frei und setzt sie auf den hellen App-Hintergrund (Katalog-Look).
# Aufruf: python freistellen.py <eingabe-ordner> <ausgabe-ordner> [dateien...]
import os, sys, glob, time
from PIL import Image, ImageFilter, ImageOps
from rembg import new_session, remove

SRC, DST = sys.argv[1], sys.argv[2]
only = set(sys.argv[3:])

PAPER = (243, 238, 229)          # --color-paper der App (oklch 95.5% 0.014 85)
SIZE, THUMB = 1400, 480          # quadratisch, passt zu den Kacheln in der App
MARGIN = 0.09                    # Rand um das Objekt

session = new_session('birefnet-general')

def process(path):
    im = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    cut = remove(im, session=session, post_process_mask=True)          # RGBA
    alpha = cut.getchannel('A')
    box = alpha.point(lambda v: 255 if v > 24 else 0).getbbox()
    if not box: return None
    cut = cut.crop(box)
    # in das Quadrat einpassen
    inner = int(SIZE * (1 - 2 * MARGIN))
    s = min(inner / cut.width, inner / cut.height)
    cut = cut.resize((max(1, int(cut.width * s)), max(1, int(cut.height * s))), Image.LANCZOS)
    canvas = Image.new('RGB', (SIZE, SIZE), PAPER)
    x = (SIZE - cut.width) // 2
    y = SIZE - int(SIZE * MARGIN) - cut.height                         # Objekt steht auf einer gedachten Linie
    # weicher Bodenschatten
    a = cut.getchannel('A')
    sh = Image.new('L', (SIZE, SIZE), 0)
    foot = a.resize((cut.width, max(1, cut.height // 9)))
    sh.paste(foot.point(lambda v: int(v * 0.55)), (x, y + cut.height - foot.height // 2))
    sh = sh.filter(ImageFilter.GaussianBlur(SIZE / 70))
    shadow = Image.new('RGB', (SIZE, SIZE), (120, 108, 92))
    canvas = Image.composite(shadow, canvas, sh.point(lambda v: int(v * 0.45)))
    canvas.paste(cut, (x, y), a)
    return canvas

files = sorted(glob.glob(os.path.join(SRC, '**', '*.jpg'), recursive=True))
if only: files = [f for f in files if os.path.basename(f) in only or os.path.relpath(f, SRC).replace('\\', '/') in only]
t0 = time.time(); ok = fail = 0
for n, f in enumerate(files, 1):
    rel = os.path.relpath(f, SRC)
    out = os.path.join(DST, rel)
    if os.path.exists(out): ok += 1; continue
    try:
        img = process(f)
        if img is None: raise RuntimeError('kein Objekt erkannt')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        img.save(out, 'JPEG', quality=88, optimize=True)
        t = img.copy(); t.thumbnail((THUMB, THUMB), Image.LANCZOS)
        t.save(out[:-4] + '_t.jpg', 'JPEG', quality=82, optimize=True)
        ok += 1
    except Exception as e:
        fail += 1; print('FEHLER', rel, e, flush=True)
    if n % 5 == 0 or n == len(files):
        el = time.time() - t0
        print(f'{n}/{len(files)} fertig, {el/60:.1f} min, noch ca. {el/n*(len(files)-n)/60:.0f} min', flush=True)
print('OK', ok, 'Fehler', fail)
