import re, sys, json, asyncio
from playwright.sync_api import sync_playwright

log = open('.tmp/w5-accept-redo/boot.log', encoding='utf-8', errors='replace').read()
m = re.search(r'dsh web:\s*(http://\S+)', log)
if not m:
    print(json.dumps({'error': 'no url in boot log'})); sys.exit(1)
url = m.group(1)

out = {'url_ok': True}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox']) 
    pg = b.new_page(viewport={'width': 1440, 'height': 1000})
    errs, fails = [], []
    pg.on('console', lambda msg: errs.append(msg.text) if msg.type == 'error' else None)
    pg.on('pageerror', lambda e: fails.append(str(e)))
    pg.goto(url, wait_until='networkidle', timeout=60000)
    pg.wait_for_timeout(4000)
    out['title'] = pg.title()
    out['body_len'] = len(pg.inner_text('body'))
    out['has_settings_nav'] = pg.locator('text=设置').count() > 0
    pg.screenshot(path='.tmp/w5-accept-redo/app-1440.png', full_page=False)
    out['console_errors'] = errs
    out['page_errors'] = fails
    # try to reach the workflow settings section to prove the plugin is mounted
    try:
        pg.get_by_role('button', name='设置').first.click(timeout=5000)
        pg.wait_for_timeout(1500)
        txt = pg.inner_text('body')
        out['settings_opened'] = True
        out['mentions_workflow'] = ('工作流' in txt) or ('Workflow' in txt)
        pg.screenshot(path='.tmp/w5-accept-redo/app-settings.png', full_page=False)
    except Exception as e:
        out['settings_opened'] = False
        out['settings_err'] = str(e).split('\n')[0]
    b.close()
print(json.dumps(out, ensure_ascii=False, indent=1))
