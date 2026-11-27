# Simulate an old cache-first SW (GitHub Pages-like max-age=600), then a new deploy,
# then a further deploy that auto-reloads via updateViaCache:'none'.
# Usage: /workspace/pwenv/bin/python tests/sw_update.py
import http.server, os, shutil, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

SRC = Path(__file__).resolve().parents[1] / 'www'
ROOT = Path('/tmp/cc-sw-www')
PORT = 8770
BASE = f'http://127.0.0.1:{PORT}/index.html'
OLD_SW = r'''
const CACHE = 'cc-old';
const ASSETS = ['./', 'index.html', 'css/style.css', 'js/engine.js', 'js/ai.js', 'js/app.js', 'manifest.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => {
    const net = fetch(e.request).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => hit || caches.match('index.html'));
    return hit || net;
  }));
});
'''

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'max-age=600')
        super().end_headers()
    def log_message(self, *a):
        pass

def start_server():
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd

def stage_new(build):
    if ROOT.exists(): shutil.rmtree(ROOT)
    shutil.copytree(SRC, ROOT)
    html = (ROOT / 'index.html').read_text().replace('content="3"', f'content="{build}"')
    (ROOT / 'index.html').write_text(html)

def deploy_over(build, sw_note=None):
    """Replace ROOT contents with the current app, keeping the same directory."""
    tmp = Path('/tmp/cc-sw-fresh')
    if tmp.exists(): shutil.rmtree(tmp)
    shutil.copytree(SRC, tmp)
    html = (tmp / 'index.html').read_text().replace('content="3"', f'content="{build}"')
    (tmp / 'index.html').write_text(html)
    if sw_note:
        (tmp / 'sw.js').write_text((tmp / 'sw.js').read_text() + f'\n/* {sw_note} */\n')
    # swap files in place
    for name in list(os.listdir(ROOT)):
        p = ROOT / name
        if p.is_dir(): shutil.rmtree(p)
        else: p.unlink()
    for name in os.listdir(tmp):
        src, dst = tmp / name, ROOT / name
        if src.is_dir(): shutil.copytree(src, dst)
        else: shutil.copy2(src, dst)
    shutil.rmtree(tmp, ignore_errors=True)

def stage_old():
    stage_new('old')
    (ROOT / 'sw.js').write_text(OLD_SW)
    app = (ROOT / 'js' / 'app.js').read_text()
    app = app.replace("navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })",
                      "navigator.serviceWorker.register('sw.js')")
    app = app.replace("if (navigator.serviceWorker.controller)", "if (false && navigator.serviceWorker.controller)")
    (ROOT / 'js' / 'app.js').write_text(app)
    html = (ROOT / 'index.html').read_text()
    for a, b in [('css/style.css?v=3', 'css/style.css'), ('js/engine.js?v=3', 'js/engine.js'),
                 ('js/ai.js?v=3', 'js/ai.js'), ('js/app.js?v=3', 'js/app.js')]:
        html = html.replace(a, b)
    (ROOT / 'index.html').write_text(html)

def wait_sw(page, timeout=15000):
    page.wait_for_function("!!navigator.serviceWorker.controller", timeout=timeout)

def cache_names(page):
    return page.evaluate("caches.keys()")

def build_meta(page):
    return page.evaluate("document.querySelector('meta[name=cc-build]') && document.querySelector('meta[name=cc-build]').content")

def clear_http_cache(page):
    cdp = page.context.new_cdp_session(page)
    cdp.send('Network.enable')
    cdp.send('Network.clearBrowserCache')
    # leave cache enabled afterwards so phase C can prove updateViaCache:'none' bypasses max-age=600

errors = []
httpd = None
try:
    stage_old()
    httpd = start_server()
    time.sleep(0.3)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = browser.new_context()
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(BASE)
        page.wait_for_selector('#seats .seat')
        wait_sw(page)
        page.wait_for_timeout(600)
        assert build_meta(page) == 'old', build_meta(page)
        keys = cache_names(page)
        print('phase A caches:', keys)
        assert any('cc-old' in k for k in keys), keys

        page.click('#startBtn')
        page.wait_for_selector('#board .hole')
        mv = page.evaluate("(()=>{const s=__cc.game.state; return __cc.E.allMoves(s,0)[0];})()")
        page.evaluate(f"__cc.onCell({mv['from']}); __cc.onCell({mv['to']});")
        page.wait_for_function("__cc.game.state.plies>=1 && !__cc.busy", timeout=8000)
        save = page.evaluate("JSON.parse(localStorage.getItem('cc.save')||'null')")
        assert save and save['moves'], save
        print('phase A plies', page.evaluate("__cc.game.state.plies"), 'save moves', len(save['moves']))

        # --- Phase B: new files on disk. Old SW + HTTP cache would still serve the old app. ---
        deploy_over('new')
        # Without busting the HTTP cache, update() may not even see the new sw.js (the Ivan/GitHub Pages case).
        page.reload(wait_until='domcontentloaded')
        page.wait_for_selector('#seats .seat, #board .hole')
        stuck = build_meta(page)
        print('phase B reload still cached?', stuck)
        assert stuck == 'old', 'expected the old cache-first SW to keep serving the old app, got ' + str(stuck)

        # Cache expiry / hard refresh equivalent: clear HTTP cache, then update the SW and reload.
        clear_http_cache(page)
        state = page.evaluate("""async () => {
          const r = await navigator.serviceWorker.getRegistration();
          const done = new Promise((res) => {
            const finish = (w) => {
              if (!w) return res('no-worker');
              if (w.state === 'activated' || w.state === 'installed') return res(w.state);
              w.addEventListener('statechange', () => { if (w.state === 'activated' || w.state === 'installed') res(w.state); });
            };
            if (r.installing) return finish(r.installing);
            r.addEventListener('updatefound', () => finish(r.installing));
            setTimeout(() => res('timeout'), 8000);
          });
          await r.update();
          return await done;
        }""")
        print('phase B SW update after cache clear:', state)
        assert state in ('installed', 'activated'), state
        page.wait_for_timeout(400)
        page.reload(wait_until='domcontentloaded')
        page.wait_for_selector('#seats .seat, #board .hole')
        page.wait_for_timeout(400)
        meta = build_meta(page)
        print('phase B after update+reload, build:', meta)
        assert meta == 'new', meta
        keys = cache_names(page)
        print('phase B caches:', keys)
        assert any(k == 'cc-v3' for k in keys), keys
        assert not any(k == 'cc-old' for k in keys), keys
        save2 = page.evaluate("JSON.parse(localStorage.getItem('cc.save')||'null')")
        assert save2 and save2['moves'], save2
        in_game = page.evaluate("!!(__cc.game && __cc.game.state && __cc.game.state.plies>0 && !document.getElementById('game').hidden)")
        can_resume = page.evaluate("!document.getElementById('resumeBtn').hidden")
        print('phase B in_game', in_game, 'can_resume', can_resume)
        assert in_game or can_resume, 'saved game lost after migrating off the old SW'
        if can_resume and not in_game:
            page.click('#resumeBtn')
            page.wait_for_selector('#board .hole')
        assert page.evaluate("__cc.game.state.plies") >= 1
        # Wait until THIS page is controlled by the new SW (needed for the auto-reload listener).
        wait_sw(page)
        page.wait_for_timeout(300)

        # --- Phase C: further deploy. HTTP cache still has max-age=600; updateViaCache:'none' must bypass it. ---
        deploy_over('newer', sw_note='newer')
        page.evaluate("""async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); }""")
        page.wait_for_function(
            "document.querySelector('meta[name=cc-build]') && document.querySelector('meta[name=cc-build]').content==='newer'",
            timeout=15000)
        page.wait_for_timeout(500)
        print('phase C build:', build_meta(page))
        assert build_meta(page) == 'newer'
        page.wait_for_function(
            "__cc.game && __cc.game.state && __cc.game.state.plies>=1 && !document.getElementById('game').hidden",
            timeout=8000)
        print('phase C plies after auto-reload:', page.evaluate("__cc.game.state.plies"))
        page.wait_for_timeout(1500)
        assert build_meta(page) == 'newer'
        print('phase C no loop, still newer')

        ctx.close(); browser.close()
finally:
    if httpd:
        httpd.shutdown()
    shutil.rmtree(ROOT, ignore_errors=True)

print('JS errors:', errors or 'none')
if errors:
    sys.exit(1)
print('SW update test passed')
