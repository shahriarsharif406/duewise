from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
        args=['--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    logs=[]
    pg.on('pageerror', lambda e: logs.append(str(e)))
    pg.clock.install()
    pg.goto('http://127.0.0.1:5199/qa/scene-harness.html?n=6')
    pg.wait_for_function('window.__ready === true', timeout=60000)
    last=0
    for t in (300, 900, 1500, 2100, 2700, 3500):
        pg.clock.run_for(t-last); last=t
        pg.screenshot(path=f'qa/intro-{t}.png')
    print(logs)
    b.close()
