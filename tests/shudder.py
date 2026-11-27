"""Assert neighbour shudders stay on their holes (Android-like mobile Chromium)."""
import math, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
PORT = 8778
# 0.15 of the distance between adjacent holes
MAX_FRAC = 0.15

def main():
    subprocess.call(['bash', '-lc', f'fuser -k {PORT}/tcp >/dev/null 2>&1 || true'])
    time.sleep(0.2)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                           cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.4)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path='/usr/bin/google-chrome',
                                  args=['--no-sandbox', '--disable-gpu=false'])
            ctx = b.new_context(
                viewport={'width': 412, 'height': 915},
                device_scale_factor=2.625,
                is_mobile=True,
                has_touch=True,
                reduced_motion='no-preference',
                user_agent=('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 '
                            '(KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36'),
            )
            pg = ctx.new_page()
            pg.goto(f'http://127.0.0.1:{PORT}/index.html?story=none', wait_until='domcontentloaded')
            pg.wait_for_function('() => window.__cc && window.__cc.startGame')

            hop = pg.evaluate("""() => {
              const E = window.CCEngine;
              const seats = [{type:'human',level:'medium'}].concat(Array(5).fill({type:'cpu',level:'easy'}));
              window.__cc.startGame({n:2, rotate:false, seats}, []);
              const s = window.__cc.game.state;
              s.board.fill(-1);
              s.marbles.forEach((m) => { m.length = 0; });
              let from=-1, mid=-1, land=-1;
              for (const k of E.CELLS) {
                if (E.CELL_TIP[k.id] >= 0) continue;
                for (let d = 0; d < 6; d++) {
                  const over = E.NEIGH[k.id * 6 + d], dest = E.JUMP[k.id * 6 + d];
                  if (over < 0 || dest < 0) continue;
                  if (E.CELL_TIP[dest] >= 0) continue;
                  from = k.id; mid = over; land = dest;
                  break;
                }
                if (from >= 0) break;
              }
              if (from < 0) return {ok:false, err:'no hop triple'};
              s.board[from] = 0; s.marbles[0].push(from);
              s.board[mid] = 1; s.marbles[1].push(mid);
              // pack neighbours of mid and land so they shudder
              const extras = [];
              for (const c of [mid, land]) {
                for (let d = 0; d < 6; d++) {
                  const n = E.NEIGH[c * 6 + d];
                  if (n >= 0 && s.board[n] === -1 && n !== from && n !== land) {
                    s.board[n] = 1; s.marbles[1].push(n); extras.push(n);
                  }
                }
              }
              s.turn = 0; s.winner = -1; s.plies = 0;
              window.__cc.renderMarbles();
              const svg = document.getElementById('board'), rot = document.getElementById('rot');
              const a = (function pos(c){ const k=E.CELLS[c]; return {x:k.x+k.z/2, y:k.z*Math.sqrt(3)/2}; })(from);
              const b = (function pos(c){ const k=E.CELLS[c]; return {x:k.x+k.z/2, y:k.z*Math.sqrt(3)/2}; })(E.NEIGH[from*6]);
              const pa = svg.createSVGPoint(); pa.x=a.x; pa.y=a.y;
              const pb = svg.createSVGPoint(); pb.x=b.x; pb.y=b.y;
              const sa = pa.matrixTransform(rot.getScreenCTM());
              const sb = pb.matrixTransform(rot.getScreenCTM());
              const hole = Math.hypot(sb.x-sa.x, sb.y-sa.y);
              return {ok:true, from, mid, land, extras, hole, legal: E.isLegal(s, 0, from, land)};
            }""")
            print('setup', hop)
            assert hop and hop['ok'] and hop['legal'], hop
            pg.wait_for_selector('.marble')

            # rest positions of every standing marble (exclude hopper)
            rest = pg.evaluate("""() => {
              const out = {};
              document.querySelectorAll('#rot .marble').forEach((g) => {
                const r = g.getBoundingClientRect();
                out[g.dataset.c] = {x:r.x+r.width/2, y:r.y+r.height/2, w:r.width, h:r.height};
              });
              return out;
            }""")

            # start sampling, then fire the hop
            pg.evaluate("""([from, land]) => {
              window.__ccShudders = [];
              const hopIds = new Set([String(from)]);
              const tick = () => {
                const rec = {};
                document.querySelectorAll('#rot .marble').forEach((g) => {
                  if (g.classList.contains('hopping') || hopIds.has(g.dataset.c)) return;
                  if (getComputedStyle(g).opacity === '0') return;
                  const r = g.getBoundingClientRect();
                  rec[g.dataset.c] = {x:r.x+r.width/2, y:r.y+r.height/2};
                });
                window.__ccShudders.push(rec);
                if (window.__ccShudders.length < 90) requestAnimationFrame(tick);
              };
              requestAnimationFrame(tick);
              window.__cc.onCell(from);
              window.__cc.onCell(land);
            }""", [hop['from'], hop['land']])

            pg.wait_for_function('() => window.__ccShudders && window.__ccShudders.length >= 70', timeout=8000)
            samples = pg.evaluate('window.__ccShudders')
            hole = hop['hole']
            cap = MAX_FRAC * hole
            worst = 0
            offenders = []
            for rec in samples:
                for c, pt in rec.items():
                    if c not in rest: continue
                    d = math.hypot(pt['x']-rest[c]['x'], pt['y']-rest[c]['y'])
                    if d > worst: worst = d
                    if d > cap + 0.25:  # tiny numeric slack in CSS px
                        offenders.append((c, d, rest[c], pt))
            print(f'hole_px={hole:.2f}  cap(0.15 hole)={cap:.2f}  worst_shift={worst:.2f}  frames={len(samples)}  rest={list(rest)}')
            if offenders:
                # unique worst per cell
                by = {}
                for c,d,r,pt in offenders:
                    if c not in by or d > by[c][0]:
                        by[c] = (d, r, pt)
                print('OFFENDERS', {c: v[0] for c,v in by.items()})
            assert not offenders, f'neighbours moved more than {MAX_FRAC} hole ({cap:.2f}px); worst={worst:.2f}px'
            print('PASS: all reaction marbles stayed within 0.15 hole of their cell')
            b.close()
    finally:
        srv.terminate()

if __name__ == '__main__':
    main()
