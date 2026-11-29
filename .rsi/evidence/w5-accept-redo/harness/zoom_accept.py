from playwright.sync_api import sync_playwright
BASE='/home/fish/projects_mine/dsh-grok-workflow/.tmp/w5-accept-redo/'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    ctx=b.new_context(device_scale_factor=4, viewport={'width':1440,'height':1000})
    pg=ctx.new_page()
    for tag in ['verified','gated']:
        pg.goto('file://'+BASE+'panel-'+tag+'.html', wait_until='load'); pg.wait_for_timeout(300)
        acc=pg.locator('[data-gw-progress-pnode="accept"]')
        acc.screenshot(path=BASE+'shot-accept-'+tag+'-zoom.png')
    b.close()
print('zoom shots done')
