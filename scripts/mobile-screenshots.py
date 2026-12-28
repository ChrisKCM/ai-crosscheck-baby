# Usage: python3 -m http.server 8766 (repo root) & python3 scripts/mobile-screenshots.py [base_url] [out_dir]
# Needs: pip install playwright && python3 -m playwright install chromium
# Mobile screenshots for README "모바일 디자인" (390x844, DPR 2) + state screenshots.
from playwright.sync_api import sync_playwright
import sys


BASE=sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:8766/"
OUT=sys.argv[2] if len(sys.argv)>2 else "docs/screenshots"
import os; os.makedirs(OUT,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True,locale="ko-KR")
    pg=ctx.new_page()
    pg.goto(BASE); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    pg.screenshot(path=f"{OUT}/mobile-1-home.png")
    # search result
    pg.fill("#q","베이비브레짜"); pg.click(".finder-row button"); pg.wait_for_timeout(900)
    pg.evaluate("document.querySelector('#verdict').scrollIntoView({block:'start'}); window.scrollBy(0,-70)"); pg.wait_for_timeout(400)
    pg.screenshot(path=f"{OUT}/mobile-2-result.png")
    # empty result
    pg.evaluate("window.scrollTo(0,0)")
    pg.fill("#q","없는브랜드"); pg.click(".finder-row button"); pg.wait_for_timeout(700)
    pg.evaluate("document.querySelector('#finder').scrollIntoView({block:'start'}); window.scrollBy(0,-64)"); pg.wait_for_timeout(400)
    pg.screenshot(path=f"{OUT}/mobile-3-empty.png")
    # error: block site.json
    ctx2=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True,locale="ko-KR")
    pg2=ctx2.new_page()
    pg2.route("**/data/site.json", lambda r: r.fulfill(status=503, body="down"))
    pg2.goto(BASE); pg2.wait_for_load_state("networkidle"); pg2.wait_for_timeout(500)
    pg2.fill("#q","카시트"); pg2.click(".finder-row button"); pg2.wait_for_timeout(900)
    pg2.evaluate("document.querySelector('#finder').scrollIntoView({block:'start'}); window.scrollBy(0,-64)"); pg2.wait_for_timeout(300)
    pg2.screenshot(path=f"{OUT}/mobile-4-error.png")
    # slow: delay site.json 5s, shoot loading state at ~4.5s
    ctx3=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True,locale="ko-KR")
    pg3=ctx3.new_page()
    import time
    pending=[]
    pg3.route("**/data/site.json", lambda r: pending.append(r))
    pg3.goto(BASE); pg3.wait_for_load_state("domcontentloaded"); pg3.wait_for_timeout(500)
    pg3.fill("#q","카시트"); pg3.click(".finder-row button"); pg3.wait_for_timeout(4400)
    pg3.evaluate("document.querySelector('#finder').scrollIntoView({block:'start'}); window.scrollBy(0,-64)"); pg3.wait_for_timeout(200)
    pg3.screenshot(path=f"{OUT}/mobile-5-slow.png")
    st=pg3.evaluate("document.querySelector('#verdict [data-state]')?.dataset.state")
    for r in pending: r.continue_()
    pg3.wait_for_timeout(1200)
    st2=pg3.evaluate("document.querySelector('#verdict .slip') ? 'result' : document.querySelector('#verdict [data-state]')?.dataset.state")
    # stale notice: pretend today is 30 days later
    ctx4=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True,locale="ko-KR")
    pg4=ctx4.new_page()
    pg4.add_init_script("{const D=Date, off=30*864e5; Date.now=()=>D.prototype.getTime.call(new D())+off;}")
    pg4.goto(BASE+"c/products-baby-strollers/"); pg4.wait_for_timeout(800)
    stale=pg4.evaluate("document.querySelector('#dataState [data-state]')?.innerText")
    pg4.screenshot(path=f"{OUT}/mobile-6-stale.png")
    print("slow state:",st,"-> after:",st2,"| stale:",stale)
