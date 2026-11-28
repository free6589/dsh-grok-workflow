import os, sys, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright
OUT=Path(os.environ["OUT3"]); OUT.mkdir(parents=True, exist_ok=True)
PORT=os.environ["PORT"]; TOKEN=Path(os.environ["TOKENFILE"]).read_text().strip()
URL=f"http://127.0.0.1:{PORT}/?token="+TOKEN
LOG=lambda *a: print("[drive3]",*a,file=sys.stderr,flush=True)
reads={"steps":[],"widths":{}}
def shot(page,n,full=False):
    page.screenshot(path=str(OUT/n),full_page=full); LOG("shot",n,"(full)" if full else "")
GEOM=r"""() => {const q=s=>document.querySelector(s);const R=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:Math.round(r.x*100)/100,y:Math.round(r.y*100)/100,w:Math.round(r.width*100)/100,h:Math.round(r.height*100)/100,area:Math.round(r.width*r.height)}};
 const corner=q('.gw-progress-corner'),fill=q('.gw-progress-corner-fill'),details=q('.gw-progress-details'),bar=q('.gw-progress-bar'),prog=q('.gw-progress');
 const cs=corner?getComputedStyle(corner):null,fcs=fill?getComputedStyle(fill):null;const fr=R(fill),cr=R(corner);
 return {vw:innerWidth,vh:innerHeight,state:fill?fill.getAttribute('data-state'):null,cornerRect:cr,fillRect:fr,barRect:R(bar),progressRect:R(prog),
  detailsHidden:details?details.hasAttribute('hidden'):null,detailsExpanded:corner?corner.getAttribute('aria-expanded'):null,
  detailsRect:(details&&!details.hasAttribute('hidden'))?R(details):{w:0,h:0,area:0},
  cornerPosition:cs?cs.position:null,cornerOverflow:cs?cs.overflow:null,fillPosition:fcs?fcs.position:null,fillInset:fcs?fcs.inset:null,fillBg:fcs?fcs.backgroundColor:null,
  fillAreaRatioToViewport:fr?+(fr.area/(innerWidth*innerHeight)).toFixed(6):null,
  fillInsideCorner:!!(fr&&cr&&fr.x>=cr.x-1&&fr.y>=cr.y-1&&(fr.x+fr.w)<=((cr.x+cr.w)+1)&&(fr.y+fr.h)<=((cr.y+cr.h)+1)),
  cornerAtTopRight:!!(cr&&(cr.x+cr.w)>=(innerWidth-40)),guardianTiles:document.querySelectorAll('[data-gw-progress-guardian-block]').length,
  dockFillBtn:!!q('.gw-progress-dock-fill'),emptyState:!!q('[data-progress-empty]')};}"""
def geom(p): return p.evaluate(GEOM)
def click_text(p,t):
    js=r"""(t)=>{const els=[...document.querySelectorAll('button,[role=tab],[role=button],a,div,span')].filter(e=>((e.innerText||'').trim()===t)&&e.getBoundingClientRect().width>0);if(!els.length)return null;const el=els[0];const r=el.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};}"""
    b=p.evaluate(js,t)
    if not b: return False
    p.mouse.click(b["x"],b["y"]); return True
COMP='div[contenteditable="true"], textarea'
def send(p,text):
    p.wait_for_selector(COMP,timeout=60000); el=p.query_selector(COMP); el.click(); p.wait_for_timeout(300)
    p.keyboard.insert_text(text); p.wait_for_timeout(400)
    got=p.evaluate(r"""()=>{const e=document.querySelector('div[contenteditable="true"],textarea');return e?(e.isContentEditable?e.innerText:e.value):''}""")
    p.keyboard.press("Enter"); return len(got or "")

with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,executable_path="/usr/bin/chromium",args=["--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--no-default-browser-check"])
    ctx=b.new_context(viewport={"width":1440,"height":900},device_scale_factor=1)
    page=ctx.new_page()
    LOG("goto"); page.goto(URL,wait_until="domcontentloaded",timeout=120000)
    page.wait_for_selector(COMP,timeout=180000); page.wait_for_timeout(1500)
    try:
        if click_text(page,"新会话"): page.wait_for_timeout(2500); reads["steps"].append("new session")
    except Exception as e: LOG("newsession",e)
    shot(page,"00-initial.png")
    send(page,"/grok on"); page.wait_for_timeout(6000)
    reads["steps"].append("grok on")
    task=("请立刻调用 grok_workflow 工具执行一个最小工作流，不要直接回答、不要跳过工具。"
          "objective 设为：『写一段约150字的说明，解释为什么单元测试要用桩替代真实网络，并自己核验要点完整』。"
          "只拆一个任务，尽快完成。")
    n=send(page,task); reads["steps"].append(f"sent tool task ({n})"); LOG("sent tool task",n)
    page.wait_for_timeout(2000); shot(page,"01-after-task.png")
    # open progress
    opened=False
    for _ in range(80):
        if click_text(page,"进度"): opened=True; break
        if page.query_selector('.gw-progress-corner-fill'): opened=True; break
        page.wait_for_timeout(500)
    reads["steps"].append(f"progress open={opened}")
    # wait for run
    t0=time.time(); appeared=False
    while time.time()-t0<240:
        g=geom(page)
        if g.get("state") is not None:
            appeared=True
            if g["state"]=="waiting" and g.get("dockFillBtn"):
                try: page.click('.gw-progress-dock-fill',timeout=3000); page.wait_for_timeout(600); page.keyboard.press("Enter"); reads["steps"].append("approved dock")
                except Exception as e: LOG("dock",e)
            if g["state"] in ("running","done","failed","cancelled"): break
        page.wait_for_timeout(500)
    reads["steps"].append(f"run appeared={appeared}"); LOG("run appeared",appeared,"state",geom(page).get("state"))
    if not appeared:
        # nudge model to actually call tool
        send(page,"你还没有调用 grok_workflow 工具。请实际调用它，objective 同上，单任务。"); reads["steps"].append("nudged tool call")
        page.wait_for_timeout(2000)
        for _ in range(240):
            g=geom(page)
            if g.get("state") is not None: appeared=True; break
            page.wait_for_timeout(500)
        reads["steps"].append(f"after nudge appeared={appeared}")
    # capture running
    running=False
    for _ in range(300):
        g=geom(page)
        if g.get("state")=="running":
            running=True; reads["widths"]["1440_running"]=g; shot(page,"10-1440-running-viewport.png"); shot(page,"10-1440-running-full.png",True)
            LOG("RUNNING fill",g["fillRect"],"ratio",g["fillAreaRatioToViewport"],"inside",g["fillInsideCorner"])
            try:
                page.click('.gw-progress-corner',timeout=5000); page.wait_for_timeout(900); gd=geom(page); reads["details_open_running"]=gd
                shot(page,"11-details-open-running.png"); shot(page,"11-details-open-running-full.png",True)
                LOG("details running hidden=",gd["detailsHidden"],"exp=",gd["detailsExpanded"],"tiles=",gd["guardianTiles"])
                page.click('.gw-progress-corner',timeout=5000); page.wait_for_timeout(500); reads["details_closed_after_running"]=geom(page)
            except Exception as e: LOG("expand-running",e)
            break
        if g.get("state") in ("done","failed","cancelled"): break
        page.wait_for_timeout(400)
    reads["caught_running"]=running; LOG("caught running",running)
    for _ in range(900):
        g=geom(page)
        if g.get("state") in ("done","failed","cancelled"): break
        page.wait_for_timeout(400)
    page.wait_for_timeout(1200); reads["final_state"]=geom(page).get("state"); LOG("final",reads["final_state"])
    shot(page,"12-final-1440.png"); shot(page,"12-final-1440-full.png",True)
    for w in (1440,768,390):
        page.set_viewport_size({"width":w,"height":900 if w>500 else 820}); page.wait_for_timeout(700)
        g=geom(page); reads["widths"][str(w)]=g; shot(page,f"20-{w}-viewport.png"); shot(page,f"20-{w}-full.png",True)
        LOG(f"W{w} state={g['state']} fill={g['fillRect']} ratio={g['fillAreaRatioToViewport']} inside={g['fillInsideCorner']} hidden={g['detailsHidden']}")
    try:
        page.set_viewport_size({"width":1440,"height":900}); page.wait_for_timeout(500)
        page.click('.gw-progress-corner',timeout=5000); page.wait_for_timeout(800); gd=geom(page); reads["details_open_final"]=gd; shot(page,"30-1440-details-open.png")
        page.click('.gw-progress-corner',timeout=5000); page.wait_for_timeout(500); reads["details_closed_final"]=geom(page)
        LOG("details final hidden=",gd["detailsHidden"],"tiles=",gd["guardianTiles"],"closed=",reads["details_closed_final"]["detailsHidden"])
    except Exception as e: LOG("final details",e)
    (OUT/"reads.json").write_text(json.dumps(reads,indent=2,ensure_ascii=False)); LOG("wrote reads.json"); b.close()
print(json.dumps({k:reads.get(k) for k in ("caught_running","final_state")},ensure_ascii=False))
