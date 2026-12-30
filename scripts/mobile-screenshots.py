# Usage: python3 -m http.server 8766 (repo root) & python3 scripts/mobile-screenshots.py [base_url] [out_dir]
# Needs: pip install playwright && python3 -m playwright install chromium
# Phone screenshots for README (390x844, DPR 2): home first screen + AI 6명 단톡방 replay + 이 기록에서만 보이는 사실, home diary, category diary, bottom sheet, compare box, brand page,
# and the screen states (empty, error + retry, slow, stale). Also checks there is no horizontal scroll at 360/390/430px.
from playwright.sync_api import sync_playwright
import os, sys, urllib.parse, urllib.request, ssl, hashlib

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8766/"
OUT = sys.argv[2] if len(sys.argv) > 2 else "docs/screenshots"
os.makedirs(OUT, exist_ok=True)
CAT = "c/products-baby-toys/"


def proxy():
    p = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    if not p:
        return None
    u = urllib.parse.urlparse(p)
    return {"server": f"{u.scheme}://{u.hostname}:{u.port}", "username": urllib.parse.unquote(u.username or ""), "password": urllib.parse.unquote(u.password or ""), "bypass": "127.0.0.1,localhost"}


CACHE = "/tmp/cdncache"; os.makedirs(CACHE, exist_ok=True)


def cdn(route):
    # Headless Chromium may not reach the web font CDN through a sandbox proxy; fetch jsDelivr files with Python instead.
    url = route.request.url; f = os.path.join(CACHE, hashlib.md5(url.encode()).hexdigest())
    if not os.path.exists(f):
        try:
            with urllib.request.urlopen(url, context=ssl.create_default_context(cafile=os.environ.get("SSL_CERT_FILE")), timeout=20) as r:
                open(f, "wb").write(r.read()); open(f + ".ct", "w").write(r.headers.get("content-type", ""))
        except Exception:
            return route.abort()
    route.fulfill(status=200, body=open(f, "rb").read(), headers={"content-type": open(f + ".ct").read(), "access-control-allow-origin": "*"})


def ctx(b, w=390, dpr=2, init=None):
    c = b.new_context(viewport={"width": w, "height": 844}, device_scale_factor=dpr, is_mobile=True, has_touch=True, locale="ko-KR", ignore_https_errors=True)
    c.route("https://cdn.jsdelivr.net/**", cdn)
    if init:
        c.add_init_script(init)
    return c


with sync_playwright() as p:
    b = p.chromium.launch()
    # no horizontal scroll
    for w in (360, 390, 430):
        pg = ctx(b, w, 1).new_page()
        for path in ["", CAT, "b/%EB%A0%88%EA%B3%A0/", "compare/?b=toys.5999146a,toys.4dada018,toys.56af00fd"]:
            pg.goto(BASE + path); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(300)
            sw, iw = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
            print(f"{w}px {path or 'home'}: scrollWidth {sw} / {iw}", "OK" if sw <= iw else "HORIZONTAL SCROLL")
    c = ctx(b); pg = c.new_page()
    pg.goto(BASE); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(7000)   # the chat replays bubble by bubble
    pg.screenshot(path=f"{OUT}/mobile-1-home.png")
    pg.click(".pex >> nth=1"); pg.wait_for_timeout(8000)
    pg.evaluate("document.querySelector('.chat-end').scrollIntoView({block:'end'}); window.scrollBy(0, 70)"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/mobile-0-chat.png")
    pg.evaluate("document.querySelector('#facts').scrollIntoView({block:'start'}); window.scrollBy(0,-64)"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/mobile-10-facts.png")
    taps = pg.evaluate("""[...document.querySelectorAll('.pick a.pex, .pick button, .chat .act, .actbar .ab, .chips .chip')].filter(e => e.getBoundingClientRect().height && e.getBoundingClientRect().height < 44).length""")
    print("touch targets under 44px in pick/chat/action bar/chips:", taps)
    pg.goto(BASE + CAT); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('.diary').scrollIntoView({block:'start'}); window.scrollBy(0,-64)"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/mobile-2-diary.png")
    pg.evaluate("window.scrollTo(0,0)")
    pg.click(".read-col.ok .bn >> nth=0"); pg.wait_for_timeout(700)
    pg.screenshot(path=f"{OUT}/mobile-3-sheet.png")
    pg.click(".sheet .act-cmp"); pg.wait_for_timeout(300); pg.click(".sheet-x")
    pg.click(".read-col.warn .bn >> nth=0"); pg.wait_for_timeout(600); pg.click(".sheet .act-cmp"); pg.wait_for_timeout(300); pg.click(".sheet-x")
    pg.goto(BASE + "compare/"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(500)
    pg.screenshot(path=f"{OUT}/mobile-4-compare.png")
    pg.goto(BASE + "b/%EB%A0%88%EA%B3%A0/"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-chat]').scrollIntoView({block:'start'}); window.scrollBy(0,-110)"); pg.wait_for_timeout(5000)
    pg.screenshot(path=f"{OUT}/mobile-5-brand.png")
    # empty search
    pg.goto(BASE + "?q=없는브랜드"); pg.wait_for_timeout(900)
    pg.evaluate("document.querySelector('#finder').scrollIntoView({block:'start'}); window.scrollBy(0,-110)"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/mobile-6-empty.png")
    # error: site.json fails
    c2 = ctx(b); pg2 = c2.new_page()
    pg2.route("**/data/site.json", lambda r: r.fulfill(status=503, body="down"))
    pg2.goto(BASE + "?q=카시트"); pg2.wait_for_timeout(1200)
    pg2.evaluate("document.querySelector('#finder').scrollIntoView({block:'start'}); window.scrollBy(0,-110)"); pg2.wait_for_timeout(300)
    pg2.screenshot(path=f"{OUT}/mobile-7-error.png")
    # slow: hold site.json, shoot the loading state at ~4.5 s
    c3 = ctx(b); pg3 = c3.new_page(); pending = []
    pg3.route("**/data/site.json", lambda r: pending.append(r))
    pg3.goto(BASE + CAT); pg3.wait_for_load_state("domcontentloaded"); pg3.wait_for_timeout(400)
    pg3.click(".read-col.ok .bn >> nth=0"); pg3.wait_for_timeout(4500)
    pg3.screenshot(path=f"{OUT}/mobile-8-slow.png")
    st = pg3.evaluate("document.querySelector('#sheet [data-state]')?.dataset.state")
    for r in pending: r.continue_()
    pg3.wait_for_timeout(1200)
    st2 = pg3.evaluate("document.querySelector('#sheet .verdict-line') ? 'result' : 'still loading'")
    # stale notice: pretend today is 30 days later
    c4 = ctx(b, init="{const D=Date, off=30*864e5; Date.now=()=>D.prototype.getTime.call(new D())+off;}"); pg4 = c4.new_page()
    pg4.goto(BASE + "c/products-baby-strollers/"); pg4.wait_for_timeout(800)
    stale = pg4.evaluate("document.querySelector('#dataState [data-state]')?.innerText")
    pg4.screenshot(path=f"{OUT}/mobile-9-stale.png")
    print("slow state:", st, "->", st2, "| stale:", (stale or '')[:60])
    b.close()
