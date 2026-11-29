import re, sys, json
from playwright.sync_api import sync_playwright
log = open('.tmp/w5-accept-redo/boot.log', encoding='utf-8', errors='replace').read()
url = re.search(r'dsh web:\s*(http://\S+)', log).group(1)
out = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1440, 'height': 1000})
    errs=[]; pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(url, wait_until='networkidle', timeout=60000)
    pg.wait_for_timeout(3000)
    # Search inline script text and loaded JS responses for our new marker.
    hit = pg.evaluate("""() => {
      const needles = ['data-gw-progress-accept-grid','gw-progress-legend-help','progress.panel.legend.help'];
      const found = new Set();
      for (const s of document.scripts){  const t = s.textContent||''; for (const n of needles) if (t.includes(n)) found.add(n); }
      const res = performance.getEntriesByType('resource').map(r=>r.name);
      return{ inlineHits:[...found], resources: res.filter(n=>/client|plugin|grok|\\.js(\\?|$)/.test(n)).slice(0,20)};
    }""")
    out.update(hit)
    # open settings, then the Workflow section, read the plugin's own page text + version
    try:
        pg.get_by_role('button', name='设置').first.click(timeout=5000); pg.wait_for_timeout(1200)
        # left nav item named Workflow (plugin registers settings.section)
        wf = pg.get_by_text('Workflow', exact=True)
        if wf.count()==0: wf = pg.get_by_text('工作流', exact=False)
        if wf.count()>0:
            wf.first.click(timeout=5000); pg.wait_for_timeout(1200)
        txt = pg.inner_text('body')
        out['settings_body_len'] = len(txt)
        out['version_0_13_65'] = '0.13.65' in txt
        out['workflow_section_present'] = ('Workflow' in txt) or ('工作流' in txt)
        pg.screenshot(path='.tmp/w5-accept-redo/app-workflow-settings.png', full_page=False)
    except Exception as e:
        out['settings_err'] = str(e).split('\n')[0]
    out['console_errors'] = errs
    b.close()
print(json.dumps(out, ensure_ascii=False, indent=1))
