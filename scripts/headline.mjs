// Turns the joined data into plain Korean sentences. Pure functions; tested in scripts/test-calc.mjs.
export const RECENT_FROM = '2017-01-01';
const SRC_KO = { kats_kr: '국표원(국내)', kats_intl: '국표원(해외 리콜 공유)', cpsc: '미국 CPSC' };
const md = (iso) => { const [y, m, d] = String(iso).split('-'); return `${y}.${Number(m)}.${Number(d)}`; };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const strip = (h) => h.replace(/<[^>]+>/g, '');
const what = (r) => {
  const base = (r.source === 'cpsc' ? (r.product || r.title) : r.product || '').replace(/\s+/g, ' ').slice(0, 64);
  return r.source === 'cpsc' && r.kind ? `${base}(${r.kind})` : base;
};
const CAT_RE = {
  'products-baby-nursery': /crib|bassinet|chest|dresser|wardrobe|bed|storage|shelf|가구|침대|서랍/i,
  'products-baby-strollers': /stroller|car seat|유모차|카시트|보호장치/i,
  'products-baby-feeding': /bottle|steriliz|breast|pump|feed|high ?chair|젖병|수유|소독/i,
  'products-baby-toys': /toy|game|doll|figure|puzzle|block|완구|장난감/i,
  'products-baby-clothing': /섬유|의류|신발|garment|cloth|hoodie|jacket|pajama|boot|shoe/i,
  'products-baby-diapering': /diaper|wipe|기저귀|물티슈/i,
  'products-baby-safety': /monitor|gate|camera|모니터|안전문/i,
  'products-baby-care': /lotion|cream|wash|sunscreen|로션|크림|선크림/i,
};
/** The record to quote for a category: same product name, then same product type as the category, then newest. */
export function pickRecord(own, catKey) {
  const re = CAT_RE[catKey];
  return own.find((r) => r.same) || (re && own.find((r) => re.test(`${r.title || ''} ${r.product || ''} ${r.cat || ''}`))) || own[0];
}
const haz = (r) => (r.hazard?.length ? ` · ${r.hazard.join('·')} 위험` : '');

export const childOwn = (it) => (it.recs || []).filter((r) => r.child && r.via === 'brand');

/** One brand's safety line: level (hot|warn|info|ok|none), badge, html text, plain text. */
export function safetyLine(it) {
  if (!it.brandKey) return { level: 'none', badge: '대조 전', text: '브랜드 사전에 없는 항목이에요.', plain: '안전 이력 대조 전' };
  const own = childOwn(it);
  const same = own.find((r) => r.same);
  if (same) {
    const t = `리콜 대상에 같은 제품명이 들어 있어요: ${md(same.date)} ${SRC_KO[same.source]} 「${what(same)}」${haz(same)}.`;
    return { level: 'hot', badge: '같은 제품명 리콜', text: esc(t), plain: t };
  }
  if (own.length) {
    const r = own[0];
    const recent = own.filter((x) => x.date >= RECENT_FROM).length;
    const t = `${it.brandName} 브랜드 아이 관련 리콜 ${own.length}건${recent !== own.length ? `(2017년 이후 ${recent}건)` : ''}. 가장 최근: ${md(r.date)} ${SRC_KO[r.source]} 「${what(r)}」${haz(r)}.`;
    return { level: recent ? 'warn' : 'info', badge: `리콜 기록 ${own.length}건`, text: esc(t), plain: t };
  }
  const other = (it.recs || []).length;
  if (other) {
    const t = `아이 관련 리콜은 없고, 같은 이름의 다른 제품·회사 기록 ${other}건이 있어요.`;
    return { level: 'info', badge: '아이 관련 기록 없음', text: esc(t), plain: t };
  }
  const t = '대조한 공식 리콜 자료 3종에서 이 브랜드 이름과 맞는 기록이 없어요.';
  return { level: 'ok', badge: '일치 기록 없음', text: esc(t), plain: t };
}

/** Category headline: the most AI-agreed brand with a recent child-product recall (same product name first). */
export function headlineFor(c) {
  const cand = c.items.map((it) => ({ it, own: childOwn(it).filter((r) => r.date >= RECENT_FROM) })).filter((x) => x.own.length);
  cand.sort((a, b) => Number(b.own.some((r) => r.same)) - Number(a.own.some((r) => r.same))
    || b.it.agree.count - a.it.agree.count || a.it.rank - b.it.rank);
  if (!cand.length) {
    const old = c.items.map((it) => ({ it, own: childOwn(it) })).filter((x) => x.own.length);
    const tail = old.length ? ` 2017년 전 기록만 있는 브랜드: ${old.map((x) => `${x.it.name} ${x.own.length}건(${x.own[0].date.slice(0, 4)}년)`).join(', ')}.` : '';
    const html = `상위 10개 브랜드 모두 2017년 이후 아이 관련 리콜 기록과 이름이 맞지 않았어요.${esc(tail)}`;
    return { target: old[0]?.it || null, html, plain: strip(html), ogTitle: `${c.name}: 최근 리콜 기록 일치 0건`, ogLine: `상위 10개 모두 2017년 이후 아이 관련 리콜 기록과 이름이 맞지 않았어요.` };
  }
  const { it, own } = cand[0];
  const r = pickRecord(own, c.key);
  const all = it.agree.count === it.agree.of;
  const n = childOwn(it).length;
  const html = `AI ${it.agree.count}곳${all ? '이 모두' : '이'} 추천한 <b>${esc(it.name)}</b>, ${r.same ? '같은 제품명이 들어간 리콜이 있어요' : `브랜드 아이 관련 리콜 기록 ${n}건`} — 예: ${md(r.date)} ${SRC_KO[r.source]} 「${esc(what(r))}」${esc(haz(r))}.`;
  return {
    target: it, html, plain: strip(html),
    ogTitle: `${it.name}: ${r.same ? '같은 제품명 리콜' : `리콜 기록 ${n}건`}`,
    ogLine: `AI ${it.agree.count}/${it.agree.of}곳 추천 · ${md(r.date)} ${SRC_KO[r.source]} · ${r.source === 'cpsc' && r.kind ? `${r.kind} 리콜` : what(r).slice(0, 30)}${haz(r)}`,
  };
}

/** Site-wide fact: of the brands all 6 AIs named, how many have a child-product recall since 2017? */
export function globalFact(cats) {
  const all = cats.flatMap((c) => c.items.filter((it) => it.agree.of > 0 && it.agree.count === it.agree.of));
  const hit = all.filter((it) => childOwn(it).some((r) => r.date >= RECENT_FROM));
  const newest = (it) => childOwn(it)[0]?.date || '';
  const names = [...new Set([...hit].sort((a, b) => Number(childOwn(b).some((r) => r.same)) - Number(childOwn(a).some((r) => r.same)) || newest(b).localeCompare(newest(a))).map((it) => it.name))].slice(0, 4);
  const html = `이번 주 AI 6곳이 <b>모두</b> 추천한 육아템 ${all.length}개 중 <b>${hit.length}개</b>는 2017년 이후 아이 관련 리콜 기록이 있는 브랜드예요${names.length ? ` (${names.map(esc).join(', ')} 등)` : ''}. AI 답에는 이런 기록이 거의 나오지 않아요.`;
  return { all: all.length, hit: hit.length, html, plain: strip(html) };
}
