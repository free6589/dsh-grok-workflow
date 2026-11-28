import os,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
OUT=Path(os.environ["OUTP"]); OUT.mkdir(parents=True,exist_ok=True)
PORT=os.environ["PORT"]; TOKEN=Path(os.environ["TOKENFILE"]).read_text().strip()
URL=f"http://127.0.0.1:{PORT}/?token="+TOKEN
L=lambda *a:print("[probe2]",*a,file=sys.stderr,flush=True)
def geom(p): return p.evaluate(r"""()=>{const q=s=>document.querySelector(s);const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),area:Math.round(r.width*r.height)}};const c=q('.gw-progress-corner'),f=q('.gw-progress-corner-fill');return {state:f?f.getAttribute('data-state'):null,corner:R(c),fill:R(f),vw:innerWidth,vh:innerHeight,ratio:f?+(R(f).area/(innerWidth*innerHeight)).toFixed(4):null,pos:c?getComputedStyle(c).position:null,ovf:c?getComputedStyle(c).overflow:null}}""")
def click_match(p, pred_js):
    bb=p.evaluate(r"""(src)=>{const f=new Function('e','return ('+src+')');const els=[...document.querySelectorAll('button,[role=tab],[role=button],a,div,span')].filter(e=>e.getBoundingClientRect().width>0&&f(e));if(!els.length)return null;const el=els[0];const r=el.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2,txt:(el.innerText||'').slice(0,30)}}""", pred_js)
    if bb: p.mouse.click(bb["x"],bb["y"]); return bb
    return None
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,executable_path="/usr/bin/chromium",args=["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"])
    page=b.new_context(viewport={"width":1440,"height":900}).new_page()
    page.goto(URL,wait_until="domcontentloaded",timeout=120000)
    page.wait_for_selector('div[contenteditable="true"], textarea',timeout=120000); page.wait_for_timeout(1800)
    # click sidebar main session (title contains grok_workflow)
    sb=click_match(page,"(e.innerText||'').includes('grok_workflow') && (e.innerText||'').length<40")
    L("sidebar click:",json.dumps(sb)); page.wait_for_timeout(2500)
    # open 进度
    pt=click_match(page,"(e.innerText||'').trim()==='进度'")
    L("progress tab click:",json.dumps(pt)); page.wait_for_timeout(1500)
    try: page.wait_for_selector('.gw-progress-corner-fill',timeout=20000)
    except Exception as e:
        print(json.dumps({"boardPresent":False,"reason":str(e)[:140]})); b.close(); sys.exit(0)
    base=geom(page); L("baseline:",json.dumps(base))
    page.evaluate(r"""()=>{const s=document.createElement('style');s.id='old-css-probe';s.textContent='.gw-progress-corner{position:static !important;overflow:visible !important;}';document.head.appendChild(s);}""")
    page.wait_for_timeout(700); old=geom(page); L("old:",json.dumps(old))
    page.screenshot(path=str(OUT/"counterfactual-old-static.png"))
    page.evaluate("()=>{const s=document.getElementById('old-css-probe');if(s)s.remove();}")
    page.wait_for_timeout(400); rest=geom(page); L("restored:",json.dumps(rest))
    out={"boardPresent":True,"baseline_fixed":base,"old_static_bug":old,"restored":rest,
         "verdict":{"fixed_fill_area":base["fill"]["area"],"bug_fill_area":old["fill"]["area"],
                    "fixed_ratio":base["ratio"],"bug_ratio":old["ratio"],
                    "detects_regression": old["fill"]["area"]>base["fill"]["area"]*10}}
    (OUT/"counterfactual.json").write_text(json.dumps(out,indent=2)); print(json.dumps(out["verdict"])); b.close()
