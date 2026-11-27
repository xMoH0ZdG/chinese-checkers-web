# Headless browser smoke test + screenshots. Usage: /workspace/pwenv/bin/python tests/browser.py
import subprocess, time, sys, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
SHOTS = '/workspace/chinese-checkers-shots'; os.makedirs(SHOTS, exist_ok=True)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
errors = []
def run():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, vp, mobile in [('desktop', {'width': 1366, 'height': 768}, False), ('phone', {'width': 390, 'height': 844}, True)]:
            ctx = b.new_context(viewport=vp, device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile)
            pg = ctx.new_page()
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            pg.goto('http://127.0.0.1:8765/index.html'); pg.wait_for_selector('#seats .seat')
            pg.screenshot(path=f'{SHOTS}/{name}-1-menu.png', full_page=False)
            pg.click('#startBtn'); pg.wait_for_selector('#board .hole')
            time.sleep(1.0)
            pg.screenshot(path=f'{SHOTS}/{name}-2-game-start.png')
            # select a legal marble of the human (blue = player 0) and show destinations
            info = pg.evaluate("""() => { const g=__cc.game, s=g.state, E=__cc.E, mask=E.landingMask(s,0);
              for (const c of s.marbles[0]) { const t=E.targets(s.board,c,[],mask); if (t.length>=2) return {c, t}; } }""")
            pg.evaluate(f"__cc.onCell({info['c']})"); time.sleep(0.3)
            pg.screenshot(path=f'{SHOTS}/{name}-3-selected.png')
            n_t = pg.evaluate("document.querySelectorAll('.tgt').length")
            assert n_t == len(info['t']), (n_t, info)
            pg.evaluate(f"__cc.onCell({info['t'][0]})")
            # wait for move + AI reply
            pg.wait_for_function("__cc.game.state.plies>=2 && !__cc.busy", timeout=10000)
            time.sleep(0.4)
            pg.screenshot(path=f'{SHOTS}/{name}-4-after-ai-reply.png')
            assert pg.evaluate("__cc.game.state.plies") == 2
            pg.click('#undoBtn'); time.sleep(0.3)
            assert pg.evaluate("__cc.game.state.plies") == 0, 'undo should take back my move and the AI reply'
            # click-through via real DOM click on a hit target
            box = pg.evaluate(f"(()=>{{const r=document.querySelector('.hit[data-c=\"{info['c']}\"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
            pg.mouse.click(*box); time.sleep(0.2)
            assert pg.evaluate("document.querySelectorAll('.tgt').length") >= 1, 'real click should select'
            # pass-and-play with board rotation: after a move the board should turn to face the next human
            pg.evaluate("__cc.startGame({n:2,rotate:true,seats:[{type:'human',level:'medium'},{type:'human',level:'medium'}]},[])")
            time.sleep(0.5)
            mv = pg.evaluate("(()=>{const s=__cc.game.state;const m=__cc.E.allMoves(s,0)[0];return m})()")
            pg.evaluate(f"__cc.onCell({mv['from']})"); pg.evaluate(f"__cc.onCell({mv['to']})")
            pg.wait_for_function("__cc.game.state.turn===1 && !__cc.busy"); time.sleep(1.1)
            rot = pg.evaluate("document.getElementById('rot').style.transform")
            print(name, 'rotation after hand-over:', rot); assert '0deg' in rot or '360' in rot or '-180' in rot or '180' in rot
            pg.screenshot(path=f'{SHOTS}/{name}-6-pass-and-play-rotated.png')
            # win screen: set up one move from victory
            pg.evaluate("""() => { const E=__cc.E, s=__cc.game.state; s.board.fill(-1); s.marbles.forEach(m=>m.length=0);
               const g=E.goalCells(s,0); let hole=-1, from=-1;
               for (const c of g) for (let d=0; d<6&&from<0; d++){ const nb=E.NEIGH[c*6+d]; if(nb>=0&&!g.includes(nb)){hole=c;from=nb;} }
               g.filter(c=>c!==hole).forEach(c=>{s.board[c]=0;s.marbles[0].push(c)}); s.board[from]=0; s.marbles[0].push(from);
               const o=E.HOME[s.seats[0]]; o.forEach(c=>{s.board[c]=1;s.marbles[1].push(c)}); s.turn=0; window.__win={from,hole}; }""")
            w = pg.evaluate("window.__win"); pg.evaluate("document.querySelector('#undoBtn')&&0")
            pg.evaluate(f"__cc.onCell({w['from']})"); pg.evaluate(f"__cc.onCell({w['hole']})")
            pg.wait_for_selector('#win:not([hidden])', timeout=8000); time.sleep(1.2)
            pg.screenshot(path=f'{SHOTS}/{name}-7-win-screen.png')
            print(name, 'win title:', pg.inner_text('#winTitle'))
            # 6-player all-CPU watch game, speed through to a screenshot mid-game
            pg.evaluate("__cc.startGame({n:6,rotate:false,seats:Array(6).fill({type:'cpu',level:'hard'})},[])")
            time.sleep(9)
            pg.screenshot(path=f'{SHOTS}/{name}-5-six-player-cpu.png')
            print(name, 'plies after 9s of 6p CPU game:', pg.evaluate("__cc.game.state.plies"))
            # sw / manifest
            if not mobile:
                time.sleep(1)
                print('service worker controlled:', pg.evaluate("navigator.serviceWorker.getRegistration().then(r=>!!r)"))
                print('manifest:', pg.evaluate("fetch('manifest.json').then(r=>r.json()).then(j=>j.name)"))
            ctx.close()
        b.close()
try: run()
finally: srv.terminate()
print('JS errors:', errors or 'none')
sys.exit(1 if errors else 0)
