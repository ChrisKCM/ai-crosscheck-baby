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
    # mark: a checked box drawn with lines (our own mark, not a logo of anyone else)
    x0, y0 = 72, 70
    d.rounded_rectangle([x0, y0, x0 + 44, y0 + 44], radius=9, outline=INK, width=5)
    d.line([(x0 + 10, y0 + 23), (x0 + 19, y0 + 33), (x0 + 35, y0 + 12)], fill=HOT, width=6)
    fk = ImageFont.truetype(MED, 30)
    d.text((x0 + 62, y0 + 4), '육아템 AI 크로스체크', font=fk, fill=INK)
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
    for f in [ROOT / 'index.html', *ROOT.glob('c/*/index.html'), *ROOT.glob('b/*/index.html'), ROOT / 'list/index.html']:
        chars |= set(f.read_text('utf-8'))
    chars |= set('0123456789 .,·…→↗✓＋－()%/:-ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz')
    vf = TTFont(NOTO)
    inst = instancer.instantiateVariableFont(vf, {'wght': 800})
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.name_IDs = ['*']; opts.notdef_outline = True
    sub = subset.Subsetter(opts); sub.populate(text=''.join(sorted(c for c in chars if ord(c) >= 32)))
    sub.subset(inst)
    out = ROOT / 'assets/fonts/noto-sans-kr-800-subset.woff2'
    inst.flavor = 'woff2'; inst.save(out)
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
    print(f"og cards: {len(og['pages'])}, heading font subset: {size // 1024} KB")
