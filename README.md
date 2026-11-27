# Chinese Checkers (web app / PWA)

Play it at **https://xmoh0zdg.github.io/chinese-checkers-web/**

Plain HTML + CSS + JS, no build step. The app lives in `www/`, which is also the GitHub Pages root.

- 2, 3, 4 or 6 players. Each seat can be Human or Computer (Easy / Medium / Hard), so you can play against the computer, pass-and-play with a friend, or a mix.
- Installable PWA (manifest + service worker + icons). On Android Chrome: menu → "Install app" / "Add to Home screen".
- Tap a marble to see legal moves, then tap a hole. Marbles are glossy animated blobs; hops squash and stretch. Undo, hint, resume and optional board rotation for passing a phone around.
- You may only finish a move in your start triangle, your target triangle, or the centre. Each player's start (faint tint) and target (stronger tint, dashed glow, flag) are marked; dimmed corners are off-limits, though you can hop through them.
- Rules and the computer player are in `www/js/engine.js` and `www/js/ai.js` (pure logic, also runnable with node).

## Play locally

    cd www && python3 -m http.server 8000

Then open http://localhost:8000 (you can also open `www/index.html` directly; installing and playing offline need http or https).

## Tests

    node tests/engine.test.js     # rules engine unit tests
    node tests/sim.js 3           # full computer-vs-computer games (2/3/4/6 players, all levels)
    node tests/strength.js 20     # Hard > Medium > Easy
    python tests/browser.py       # headless Chrome smoke test + screenshots (needs Playwright)

## Wrapping as a native Android app later (Capacitor)

    npm init -y && npm i @capacitor/core @capacitor/cli @capacitor/android
    npx cap init "Chinese Checkers" com.example.checkers --web-dir www
    npx cap add android && npx cap sync && npx cap open android

The same `www/` folder is the web root, so nothing needs rewriting.

## Hosting

This repo is deployed to GitHub Pages from `www/` by `.github/workflows/pages.yml`. Asset paths are relative so the app works under the `/chinese-checkers-web/` subpath.

Regenerate icons with `python3 tools/make_icons.py` (needs Pillow). Bump `CACHE` in `www/sw.js` and the `?v=` query strings on the CSS/JS links in `index.html` when you ship changes. The service worker is network-first for app files so updates show up on the next visit.
