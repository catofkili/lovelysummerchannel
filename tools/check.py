# Acceptance gate: run from site/ as `python3 tools/check.py` after `python3 tools/build.py`.
# Checks data shape, image files (no EXIF/XMP leaks), that index.html only references local files,
# JS syntax, and renders the page in headless Chrome at desktop + phone sizes (no console errors,
# every photo tile and every series panel present). Exit 1 with a list of failures otherwise.
import json, os, re, subprocess, socket, sys, time, glob
os.chdir(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'))
fail = []
def need(cond, msg):
    if not cond: fail.append(msg)

rows = [l for l in open('picks.tsv', encoding='utf-8') if l.strip() and not l.startswith('#')]
m = re.search(r'window\.PHOTOS\s*=\s*(\[.*\])\s*;?\s*$', open('data/photos.js', encoding='utf-8').read(), re.S)
need(m, 'data/photos.js must be `window.PHOTOS = [...]`')
photos = json.loads(m.group(1)) if m else []
need(len(photos) == len(rows), f'photos {len(photos)} != picks rows {len(rows)}')
ids = [p['id'] for p in photos]
need(len(set(ids)) == len(ids), 'duplicate ids')
chapters_src = open('data/chapters.js', encoding='utf-8').read()
chapters = re.findall(r"id:\s*'([a-z]+)'", chapters_src)
for sid in re.findall(r"'([a-z]+-[a-z0-9-]+)'", chapters_src.split('window.SELECTED', 1)[-1]):
    need(sid in ids, f'SELECTED id {sid} not in photos.js')
for p in photos:
    need(p['ch'] in chapters, f'{p["id"]} unknown chapter {p["ch"]}')
    need(max(p['w'], p['h']) <= 3840, f'{p["id"]} too large')
    need(p['lqip'].startswith('data:image/jpeg;base64,') and len(p['lqip']) < 3000, f'{p["id"]} bad lqip')
    for f in (p['src'], p.get('mid', p['src']), p['thumb']):
        need(os.path.isfile(f), f'missing {f}')
        if os.path.isfile(f):
            head = open(f, 'rb').read(200000)
            need(b'Exif\x00\x00' not in head and b'http://ns.adobe.com/xap' not in head, f'{f} has EXIF/XMP')
for d in ('l', 'm', 's'):
    for f in os.listdir(f'img/{d}'):
        need(f.rsplit('.', 1)[0] in ids, f'orphan image img/{d}/{f}')

html = open('index.html', encoding='utf-8').read()
refs = re.findall(r'(?:src|href)="([^"#]+)"', html)
for r in refs:
    if r.startswith(('http:', 'https:', '//')): fail.append(f'remote ref {r}')
    elif not r.startswith(('mailto:', 'data:')) and not os.path.exists(r.split('?')[0]): fail.append(f'missing ref {r}')
for js in glob.glob('js/*.js'):
    r = subprocess.run(['node', '--check', js], capture_output=True, text=True)
    need(r.returncode == 0, f'node --check {js}: {r.stderr[-300:]}')

s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    for w in ('1440,900', '390,844'):
        r = subprocess.run([chrome, '--headless=new', '--disable-gpu', f'--window-size={w}', '--enable-logging=stderr', '--v=0',
                            '--virtual-time-budget=20000', '--dump-dom', f'http://127.0.0.1:{port}/index.html'],
                           capture_output=True, text=True, timeout=120)
        errs = [l for l in r.stderr.splitlines() if 'CONSOLE' in l and ('Uncaught' in l or 'Error' in l)]
        need(not errs, f'[{w}] console errors: ' + ' | '.join(errs)[:600])
        need(len(re.findall(r'data-photo-id="', r.stdout)) >= len(photos), f'[{w}] missing gallery tiles')
        need(len(re.findall(r'data-chapter-panel="', r.stdout)) == len(chapters), f'[{w}] series panels != {len(chapters)}')
finally:
    srv.terminate()

print('\n'.join(fail) if fail else f'CHECK OK: {len(photos)} photos, {len(chapters)} series')
sys.exit(1 if fail else 0)
