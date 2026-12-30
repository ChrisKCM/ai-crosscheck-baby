#!/usr/bin/env python3
"""Builds binary assets after scripts/build.mjs:
  1) og/*.png  — 1200x630 share cards with the page's real headline (text from data/og.json)
  2) assets/fonts/noto-sans-kr-800-subset.woff2 — heading font subset to the glyphs the pages use
Fonts (SIL OFL 1.1): Pretendard for the share cards (rendered into images only, not redistributed),
Noto Sans KR (wght 800 instance, subset) for page headings; licence text in assets/fonts/OFL-NotoSansKR.txt.
Needs: python3, Pillow, fontTools (+brotli). Usage: python3 scripts/make-assets.py
Font paths can be overridden with PRETENDARD_BOLD, PRETENDARD_MEDIUM, NOTO_SANS_KR.
"""
import json, os, glob, pathlib
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOME = pathlib.Path.home() / '.fonts'
BOLD = os.environ.get('PRETENDARD_BOLD', str(HOME / 'Pretendard-Bold.otf'))
MED = os.environ.get('PRETENDARD_MEDIUM', str(HOME / 'Pretendard-Medium.otf'))
NOTO = os.environ.get('NOTO_SANS_KR', str(HOME / 'NotoSansKR.ttf'))
HANDFONT = os.environ.get('NANUM_PEN', str(HOME / 'NanumPenScript-Regular.ttf'))

PAPER, INK, INK2, MUTE, HOT, LINE = (246, 241, 231), (29, 27, 22), (74, 69, 57), (125, 117, 100), (180, 54, 26), (226, 217, 198)


def wrap(draw, text, font, width, max_lines):
    lines, cur = [], ''
    for ch in text:
        trial = cur + ch
        if draw.textlength(trial, font=font) <= width:
            cur = trial
            continue
        # break at the last space if there is one in the current line
        cut = cur.rfind(' ')
        if cut > len(cur) * 0.5:
            lines.append(cur[:cut]); cur = cur[cut + 1:] + ch
        else:
            lines.append(cur); cur = ch
        if len(lines) == max_lines:
            break
    else:
        if cur:
            lines.append(cur)
        return lines
    last = lines[-1]
    while draw.textlength(last + '…', font=font) > width and last:
        last = last[:-1]
    lines[-1] = last.rstrip() + '…'
    return lines


def card(p):
    W, H = 1200, 630
    im = Image.new('RGB', (W, H), PAPER)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 14], fill=INK)
    # mark: a ruled notebook page with a red margin, drawn with lines (our own mark, not anyone's logo)
    x0, y0 = 72, 66
    d.rounded_rectangle([x0, y0, x0 + 40, y0 + 50], radius=6, outline=INK, width=4)
    for k in range(3):
        d.line([(x0 + 14, y0 + 15 + k * 11), (x0 + 33, y0 + 15 + k * 11)], fill=INK2, width=3)
    d.line([(x0 + 9, y0 + 6), (x0 + 9, y0 + 44)], fill=HOT, width=3)
    fk = ImageFont.truetype(MED, 30)
    d.text((x0 + 60, y0 + 6), '육아템 AI 말 바뀜 일지', font=fk, fill=INK)
    fk2 = ImageFont.truetype(MED, 28)
    kicker = wrap(d, p['kicker'], fk2, W - 144, 1)[0]
    d.text((72, 150), kicker, font=fk2, fill=HOT)
    ft = ImageFont.truetype(BOLD, 64)
    tl = wrap(d, p['title'], ft, W - 144, 2)
    y = 196
    for line in tl:
        d.text((72, y), line, font=ft, fill=INK); y += 80
    fl = ImageFont.truetype(MED, 34)
    y += 14
    for line in wrap(d, p['line'], fl, W - 144, 3 if len(tl) == 1 else 2):
        d.text((72, y), line, font=fl, fill=INK2); y += 48
    d.line([(72, H - 86), (W - 72, H - 86)], fill=LINE, width=2)
    ff = ImageFont.truetype(MED, 24)
    d.text((72, H - 66), wrap(d, p['foot'], ff, W - 144, 1)[0], font=ff, fill=MUTE)
    out = ROOT / p['file']
    out.parent.mkdir(parents=True, exist_ok=True)
    im.convert('P', palette=Image.ADAPTIVE, colors=48).save(out, optimize=True)


def font_subset():
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    from fontTools import subset
    chars = set()
    for f in [ROOT / 'index.html', *ROOT.glob('c/*/index.html'), *ROOT.glob('b/*/index.html'), ROOT / 'compare/index.html', ROOT / 'assets/chat.js']:
        chars |= set(f.read_text('utf-8'))   # assets/chat.js: forecast headings the home picker draws in the browser
    chars |= set('0123456789 .,·…→↗✓＋－()%/:-ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz')
    vf = TTFont(NOTO)
    inst = instancer.instantiateVariableFont(vf, {'wght': 800})
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.name_IDs = ['*']; opts.notdef_outline = True
    sub = subset.Subsetter(opts); sub.populate(text=''.join(sorted(c for c in chars if ord(c) >= 32)))
    sub.subset(inst)
    out = ROOT / 'assets/fonts/noto-sans-kr-800-subset.woff2'
    inst.flavor = 'woff2'; inst.save(out)
    return out.stat().st_size


def hand_subset():
    """Nanum Pen Script (OFL) subset for the handwritten notes: only the glyphs inside .hand / .entry-mood and the advice
    strings assets/app.js and scripts/diary.mjs can show."""
    import re
    from fontTools import subset
    from fontTools.ttLib import TTFont
    chars = set('0123456789 .,!?~·→()%/:-주곳째그대로믿을만한신호번더확인아직지켜볼때흐름보는중참고만보통매바뀜잠잠보통인말이많이뀐')
    pat = re.compile(r'class="[^"]*\b(?:hand|entry-mood)\b[^"]*">([^<]*)<')
    for f in [ROOT / 'index.html', *ROOT.glob('c/*/index.html'), *ROOT.glob('b/*/index.html'), ROOT / 'compare/index.html']:
        for m in pat.finditer(f.read_text('utf-8')):
            chars |= set(m.group(1))
    for f in [ROOT / 'scripts/diary.mjs']:
        for m in re.finditer(r"advice: '([^']*)'", f.read_text('utf-8')):
            chars |= set(m.group(1))
    font = TTFont(HANDFONT)
    opts = subset.Options(); opts.flavor = 'woff2'; opts.name_IDs = ['*']; opts.notdef_outline = True
    sub = subset.Subsetter(opts); sub.populate(text=''.join(sorted(c for c in chars if ord(c) >= 32)))
    sub.subset(font)
    out = ROOT / 'assets/fonts/nanum-pen-subset.woff2'
    font.flavor = 'woff2'; font.save(out)
    return out.stat().st_size


if __name__ == '__main__':
    og = json.loads((ROOT / 'data/og.json').read_text('utf-8'))
    keep = {p['file'] for p in og['pages']}
    for old in glob.glob(str(ROOT / 'og/*.png')):
        if os.path.relpath(old, ROOT) not in keep:
            os.remove(old)
    for p in og['pages']:
        card(p)
    size = font_subset()
    hsize = hand_subset()
    print(f"og cards: {len(og['pages'])}, heading font subset: {size // 1024} KB, hand font subset: {hsize // 1024} KB")
