import sys, time
from playwright.sync_api import sync_playwright
# usage: shot.py out.png width height query [wait_ms]
out, w, h, query = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
wait = int(sys.argv[5]) if len(sys.argv) > 5 else 800
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
        args=['--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
    logs = []
    pg.on('console', lambda m: logs.append(m.type + ': ' + m.text))
    pg.on('pageerror', lambda e: logs.append('PAGEERROR: ' + str(e)))
    pg.goto('http://127.0.0.1:5199/qa/scene-harness.html?' + query)
    pg.wait_for_function('window.__ready === true', timeout=60000)
    pg.wait_for_timeout(wait)
    pg.screenshot(path=out)
    for l in logs[:15]: print(l)
    b.close()
