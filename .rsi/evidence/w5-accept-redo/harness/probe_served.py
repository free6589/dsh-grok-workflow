import re, json
from playwright.sync_api import sync_playwright
log=open('.tmp/w5-accept-redo/boot.log',encoding='utf-8',errors='replace').read()
url=re.search(r'dsh web:\s*(http://\S+)',log).group(1)
JS = """async () => {
  const u = performance.getEntriesByType('resource').map(r=>r.name).find(n=>n.includes('dsh-grok-workflow/client.js'));
  if(!u) return{  found:false };
  const t = await (await fetch(u)).text();
  const needles = ['data-gw-progress-accept-grid','gw-progress-legend-help','progress.panel.legend.help','Three dots: ledger / real-machine / user-perspective checks'];
  const hits = {};
  for (const n of needles) hits[n] = t.includes(n);
  return{  found:true, length:t.length, hits };
}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    pg=b.new_page(); pg.goto(url,wait_until='networkidle',timeout=60000); pg.wait_for_timeout(2500)
    print(json.dumps(pg.evaluate(JS),ensure_ascii=False,indent=1))
    b.close()
