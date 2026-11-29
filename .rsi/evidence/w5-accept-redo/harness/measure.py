import json
from playwright.sync_api import sync_playwright

def measure(pg, path, width, tag):
    pg.set_viewport_size({'width': width, 'height': 1000})
    pg.goto('file://' + path, wait_until='load')
    pg.wait_for_timeout(400)
    r = {}
    box = pg.locator('[data-gw-progress-legend-box]')
    r['legend_boxes'] = box.count()
    r['box_tag'] = box.first.evaluate('e=>e.tagName') if box.count() else None
    r['box_open_attr'] = box.first.evaluate('e=>e.hasAttribute("open")') if box.count() else None
    helpb = pg.locator('[data-gw-progress-legend-help]')
    r['help_text'] = helpb.first.inner_text() if helpb.count() else None
    r['help_aria'] = helpb.first.get_attribute('aria-label') if helpb.count() else None
    ul = pg.locator('[data-gw-progress-legend]')
    r['ul_visible_closed'] = ul.first.is_visible() if ul.count() else None
    r['ul_rect_closed'] = ul.first.bounding_box() if ul.count() else None
    pg.screenshot(path=f'.tmp/w5-accept-redo/shot-{tag}-{width}-closed.png', full_page=True)
    if helpb.count():
        helpb.first.click()
        pg.wait_for_timeout(300)
    r['box_open_after_click'] = box.first.evaluate('e=>e.hasAttribute("open")') if box.count() else None
    r['ul_visible_open'] = ul.first.is_visible() if ul.count() else None
    r['legend_items'] = pg.locator('.gw-progress-legend-item').count()
    r['legend_texts'] = [pg.locator('.gw-progress-legend-item').nth(i).inner_text() for i in range(pg.locator('.gw-progress-legend-item').count())]
    pg.screenshot(path=f'.tmp/w5-accept-redo/shot-{tag}-{width}-open.png', full_page=True)
    # acceptance card
    acc = pg.locator('[data-gw-progress-pnode="accept"]')
    r['accept_state'] = acc.get_attribute('data-state') if acc.count() else None
    cells = pg.locator('[data-gw-progress-accept-grid]')
    r['accept_cells'] = cells.count()
    r['accept_cells_detail'] = []
    for i in range(cells.count()):
        c = cells.nth(i)
        r['accept_cells_detail'].append({'key': c.get_attribute('data-gw-progress-accept-grid'), 'state': c.get_attribute('data-state'), 'title': c.get_attribute('title')})
    return r

out = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    pg = b.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    out['verified_1440'] = measure(pg, '/home/fish/projects_mine/dsh-grok-workflow/.tmp/w5-accept-redo/panel-verified.html', 1440, 'verified')
    out['verified_390'] = measure(pg, '/home/fish/projects_mine/dsh-grok-workflow/.tmp/w5-accept-redo/panel-verified.html', 390, 'verified')
    out['gated_1440'] = measure(pg, '/home/fish/projects_mine/dsh-grok-workflow/.tmp/w5-accept-redo/panel-gated.html', 1440, 'gated')
    out['console_errors'] = errs
    b.close()
print(json.dumps(out, ensure_ascii=False, indent=1))
