from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
        args=['--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    logs=[]
    pg.on('pageerror', lambda e: logs.append('ERR '+str(e)))
    pg.on('console', lambda m: logs.append(m.type+': '+m.text) if m.type in ('error','warning') else None)
    pg.add_init_script("""
      window.__draws=0;
      for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
        for (const f of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']) {
          const o = C.prototype[f]; if (!o) continue;
          C.prototype[f] = function(...a){ window.__draws++; return o.apply(this,a); };
        }
      }""")
    pg.goto('http://127.0.0.1:5199/qa/scene-harness.html?n=8&reduced=1')
    pg.wait_for_function('window.__ready === true', timeout=60000)
    pg.wait_for_timeout(1500)
    pg.evaluate('window.__draws=0'); pg.evaluate('window.__scene.highlight(null)'); pg.wait_for_timeout(1500)
    print('draw calls per frame (8 clients, incl. transmission pass):', pg.evaluate('window.__draws'))
    pg.mouse.move(700, 450); pg.wait_for_timeout(500)
    print('tip:', pg.evaluate("document.getElementById('tip').textContent"), pg.evaluate("document.getElementById('host').querySelector('canvas').style.cursor"))
    pg.screenshot(path='qa/hover.png')
    pg.mouse.click(700, 450); pg.wait_for_timeout(300)
    print('selected:', pg.evaluate('window.__selected'))
    pg.mouse.move(100, 800); pg.wait_for_timeout(300)
    pg.evaluate("window.__scene.highlight('atlas')"); pg.wait_for_timeout(600)
    pg.evaluate("window.__scene.setDrawerOffset(380)"); pg.wait_for_timeout(1200)
    pg.screenshot(path='qa/drawer.png')
    pg.evaluate("window.__scene.dispose()"); pg.wait_for_timeout(300)
    print('canvas after dispose:', pg.evaluate("document.querySelectorAll('#host canvas, #host div').length"))
    print(logs)
    b.close()
