# Stellt neu hochgeladene Fotos automatisch frei (läuft auf dem Server, ausgelöst von inventar-freisteller.path).
# api.php legt pro neuem Foto eine leere Datei in <data>/freistellen/ an (Name: itemId__fotoId).
# Dieses Skript arbeitet die Warteschlange ab: Original nach photos_original/ sichern, Foto freistellen,
# auf den hellen App-Hintergrund setzen und das Foto in photos/ ersetzen.
#   freisteller.py                       Warteschlange abarbeiten
#   freisteller.py --probe <ein> <aus>    alle .jpg aus <ein> freistellen und nach <aus> schreiben (Test)
import os, sys, time, glob
import onnxruntime as ort
from PIL import Image, ImageFilter, ImageOps
from rembg import new_session, remove

DATA = os.environ.get('INVENTAR_DATA', '/var/www/inventar-data')
MODEL = os.environ.get('FREISTELLER_MODELL', 'isnet-general-use')   # passt in den Arbeitsspeicher des Servers
PAPER = (243, 238, 229)          # --color-paper der App
SIZE, THUMB = 1400, 480
MARGIN = 0.09
NAME_RE = __import__('re').compile(r'^([a-f0-9-]{36}|shop|pantry__[A-Za-z0-9-]+)__[a-f0-9-]{36}$')   # Gegenstände, Einkaufsartikel, Vorratsprodukte

def log(*a):
    print(time.strftime('%Y-%m-%d %H:%M:%S'), *a, flush=True)

def session():
    o = ort.SessionOptions()                       # sparsam: kein Speicher-Pool, wenige Threads
    o.enable_cpu_mem_arena = False; o.enable_mem_pattern = False
    o.intra_op_num_threads = 2; o.inter_op_num_threads = 1
    return new_session(MODEL, sess_opts=o)

def process(path, sess):
    im = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    cut = remove(im, session=sess, post_process_mask=True)
    alpha = cut.getchannel('A')
    box = alpha.point(lambda v: 255 if v > 24 else 0).getbbox()
    if not box: return None
    # zu wenig erkannt (z. B. nur ein Fleck) -> lieber Original behalten
    bw, bh = box[2] - box[0], box[3] - box[1]
    if bw * bh < 0.02 * im.width * im.height: return None
    cut = cut.crop(box)
    inner = int(SIZE * (1 - 2 * MARGIN))
    s = min(inner / cut.width, inner / cut.height)
    cut = cut.resize((max(1, int(cut.width * s)), max(1, int(cut.height * s))), Image.LANCZOS)
    canvas = Image.new('RGB', (SIZE, SIZE), PAPER)
    x = (SIZE - cut.width) // 2
    y = SIZE - int(SIZE * MARGIN) - cut.height
    a = cut.getchannel('A')
    sh = Image.new('L', (SIZE, SIZE), 0)
    foot = a.resize((cut.width, max(1, cut.height // 9)))
    sh.paste(foot.point(lambda v: int(v * 0.55)), (x, y + cut.height - foot.height // 2))
    sh = sh.filter(ImageFilter.GaussianBlur(SIZE / 70))
    shadow = Image.new('RGB', (SIZE, SIZE), (120, 108, 92))
    canvas = Image.composite(shadow, canvas, sh.point(lambda v: int(v * 0.45)))
    canvas.paste(cut, (x, y), a)
    return canvas

def save(img, dest):
    """dest ohne .jpg; schreibt erst in Hilfsdateien und tauscht dann aus, damit nie ein halbes Bild ausgeliefert wird"""
    t = img.copy(); t.thumbnail((THUMB, THUMB), Image.LANCZOS)
    img.save(dest + '.jpg.neu', 'JPEG', quality=88, optimize=True)
    t.save(dest + '_t.jpg.neu', 'JPEG', quality=82, optimize=True)
    os.replace(dest + '.jpg.neu', dest + '.jpg')
    os.replace(dest + '_t.jpg.neu', dest + '_t.jpg')

def probe(src, dst):
    sess = session(); os.makedirs(dst, exist_ok=True)
    for f in sorted(glob.glob(os.path.join(src, '*.jpg'))):
        t = time.time(); img = process(f, sess)
        if img: save(img, os.path.join(dst, os.path.basename(f)[:-4]))
        log(os.path.basename(f), 'ok' if img else 'Original behalten', round(time.time() - t, 1), 's')

def queue():
    qdir = os.path.join(DATA, 'freistellen')
    sess = None
    while True:
        jobs = sorted(os.listdir(qdir)) if os.path.isdir(qdir) else []
        if not jobs: return
        for job in jobs:
            qf = os.path.join(qdir, job)
            if not NAME_RE.match(job):                       # auch Reste eines abgestürzten Laufs (.arbeit)
                if job.endswith('.arbeit'): log(job[:-7].replace('__', '/'), 'abgebrochen, Original bleibt')
                os.remove(qf); continue
            os.rename(qf, qf + '.arbeit'); qf += '.arbeit'      # stürzt dieser Lauf ab, wird das Foto nicht endlos wiederholt
            rel = job.replace('__', '/')
            photo = os.path.join(DATA, 'photos', rel)
            orig = os.path.join(DATA, 'photos_original', rel)
            try:
                if not os.path.isfile(photo + '.jpg'):          # inzwischen gelöscht
                    log(rel, 'Foto nicht mehr da'); continue
                if not os.path.isfile(orig + '.jpg'):           # Original sichern (nur einmal)
                    os.makedirs(os.path.dirname(orig), exist_ok=True)
                    for suf in ('.jpg', '_t.jpg'):
                        if os.path.isfile(photo + suf):
                            with open(photo + suf, 'rb') as a, open(orig + suf, 'wb') as b: b.write(a.read())
                if sess is None: sess = session()
                t = time.time()
                img = process(orig + '.jpg', sess)
                if img is None: log(rel, 'kein Gegenstand erkannt, Original bleibt'); continue
                if not os.path.isfile(photo + '.jpg'):          # während der Arbeit gelöscht
                    log(rel, 'Foto nicht mehr da'); continue
                save(img, photo)
                log(rel, 'freigestellt in', round(time.time() - t, 1), 's')
            except Exception as e:
                log(rel, 'FEHLER', repr(e))
            finally:
                if os.path.exists(qf): os.remove(qf)

if __name__ == '__main__':
    if len(sys.argv) == 4 and sys.argv[1] == '--probe': probe(sys.argv[2], sys.argv[3])
    else: queue()
