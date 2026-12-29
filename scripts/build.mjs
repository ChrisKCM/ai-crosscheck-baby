// AI 말 바뀜 일지 (육아템) — prerenders the site from the weekly snapshot: every diary entry, number and brand is in
// the first HTML.
//   node scripts/build.mjs
// Inputs : data/manifest.json, data/categories/*.json (GenRank.com API v2),
//          data/raw/questions__{slug}__history.json (GET /questions/{slug}/history: per-AI, per-week answers),
//          data/safety/safety.json (recall join, secondary annotation), data/refresh-log.json
// Outputs: index.html, c/{key}/index.html, c/{key}/feed.xml, b/{slug}/index.html, compare/index.html, list/ (redirect),
//          feed.xml, alert.ics, data/site.json, data/og.json, sitemap.xml, robots.txt
// Every block that shows data carries data-block and ends with <!--/db-->; scripts/test-calc.mjs checks that each one
// links to a GenRank.com page.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { rawName, rawHref } from '../src/genrank-api.mjs';
import { sameLine, detectBrand } from './safety-match.mjs';
import { safetyLine, childOwn, RECENT_FROM } from './headline.mjs';
import { editionLabel, nextMonday } from './weeks.mjs';
import { buildDiary, aiShort } from './diary.mjs';

const root = new URL('../', import.meta.url);
const SITE = 'https://chriskcm.github.io/ai-crosscheck-baby/';
const REPO = 'https://github.com/ChrisKCM/ai-crosscheck-baby';
const GR = 'https://www.genrank.com';
const NAME = '육아템 AI 말 바뀜 일지';
const readJSON = async (p) => JSON.parse(await readFile(new URL(p, root), 'utf8'));
const manifest = await readJSON('data/manifest.json');
const safety = existsSync(new URL('data/safety/safety.json', root)) ? await readJSON('data/safety/safety.json') : { brands: {}, entityBrand: {}, sources: [] };
const { brands: brandDict } = await readJSON('data/safety/brands.json');
const refreshLog = existsSync(new URL('data/refresh-log.json', root)) ? await readJSON('data/refresh-log.json') : { entries: [] };
const brandByKey = Object.fromEntries(brandDict.map((b) => [b.key, b]));
const SRC = Object.fromEntries((safety.sources || []).map((s) => [s.id, s]));

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// GenRank.com page addresses (checked on the live site 2026-12-27): category, weekly edition, brand, question, sources.
const grCat = (key) => `${GR}/ko-kr/c/${encodeURIComponent(key)}`;
const grWeek = (key, week) => `${GR}/ko-kr/w/${editionLabel(week)}/c/${encodeURIComponent(key)}`;
const grEnt = (slug) => `${GR}/ko-kr/e/${encodeURIComponent(slug)}`;
const grQ = (slug) => `${GR}/ko-kr/q/${encodeURIComponent(slug)}`;
const GR_SOURCES = `${GR}/ko-kr/sources`;
const GR_PARENT = `${GR}/ko-kr/c/products-baby`;
const pathCat = (key) => `c/${key}/`;
const pathBrand = (slug) => `b/${encodeURIComponent(slug)}/`;
const md = (iso) => { const [y, m, d] = String(iso).split('-'); return `${y}.${Number(m)}.${Number(d)}`; };
const mdShort = (iso) => { const [, m, d] = String(iso).split('-'); return `${Number(m)}.${Number(d)}`; };
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const mdw = (iso) => `${md(iso)}(${DOW[new Date(`${iso}T00:00:00Z`).getUTCDay()]})`;
const monthDay = (iso) => { const [, m, d] = String(iso).split('-'); return `${Number(m)}월 ${Number(d)}일`; };
const SHORT_CAT = {
  'products-baby-nursery': '아기침대·가구', 'products-baby-safety': '모니터·안전', 'products-baby-clothing': '유아동 의류',
  'products-baby-care': '스킨케어·목욕', 'products-baby-strollers': '유모차·카시트', 'products-baby-feeding': '수유·이유',
  'products-baby-diapering': '기저귀·물티슈', 'products-baby-toys': '장난감',
};
const CAT_WORDS = {
  'products-baby-nursery': ['아기침대', '침대', '범퍼침대', '가구', '수납장', '옷장'],
  'products-baby-safety': ['베이비 모니터', '모니터', '홈캠', '안전문', '안전용품', '카메라', '베이비캠'],
  'products-baby-clothing': ['의류', '옷', '유아복', '내복', '신발', '아동복'],
  'products-baby-care': ['스킨케어', '로션', '크림', '목욕', '바디워시', '선크림'],
  'products-baby-strollers': ['유모차', '카시트', '절충형', '디럭스', '휴대용 유모차', '쌍둥이 유모차'],
  'products-baby-feeding': ['수유', '젖병', '소독기', '분유제조기', '유축기', '이유식'],
  'products-baby-diapering': ['기저귀', '물티슈', '팬티형'],
  'products-baby-toys': ['장난감', '완구', '블록', '사운드북'],
};
const catCode = (key) => key.replace('products-baby-', '');
// Korean subject particle after an AI name: ChatGPT가, 네이버 AI 브리핑이, 네이버 AI탭이
const ga = (word) => {
  const ch = String(word).trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code >= 0 && code <= 11171) return code % 28 ? '이' : '가';
  return /[lmnr]$/i.test(ch) ? '이' : '가';
};

// ---------- model ----------
const rawRec = (path) => { try { return JSON.parse(readFileSync(new URL('../data/raw/' + rawName(path), import.meta.url), 'utf8')); } catch { return null; } };
const safetyCache = {};
/** Recall annotation for any brand the diary mentions (top 10 entities are pre-joined; others matched by name). */
function safetyFor(id, name) {
  if (safetyCache[id]) return safetyCache[id];
  const bkey = safety.entityBrand?.[id] ?? detectBrand(name, brandDict);
  const sb = bkey ? safety.brands?.[bkey] : null;
  const it = sb
    ? { name, brandKey: bkey, brandName: sb.name || brandByKey[bkey]?.name, recs: (sb.records || []).map((x) => ({ ...x, same: sameLine(name, brandByKey[bkey] || {}, x) })) }
    : { name, brandKey: null, brandName: null, recs: [] };
  const line = safetyLine(it);
  const own = childOwn(it);
  return (safetyCache[id] = { it, line, recUrl: own[0]?.url || null, child: own.length, recent: own.filter((r) => r.date >= RECENT_FROM).length });
}

const cats = [];
const missingCats = [];
for (const c of manifest.categories) {
  const d = await readJSON(`data/categories/${c.key}.json`);
  const rows = d.rankings?.rankings || [];
  if (!rows.length) { missingCats.push({ key: c.key, name: c.name, kept: false }); continue; }
  const surfaces = d.matrix?.surfaces || [];
  const questions = (d.questions?.questions || []).filter((q) => q.status === 'active' && !q.region_id);
  const histories = {};
  const histPaths = [];
  for (const q of questions) {
    const p = `/questions/${q.slug}/history`;
    const r = rawRec(p);
    if (r?.response) { histories[q.slug] = r.response; histPaths.push(p); }
  }
  const rankOf = Object.fromEntries(rows.map((r) => [r.id, r.rank]));
  const D = buildDiary({ surfaces, questions, histories, methodWeeks: d.history?.weeks || [], rankOf });
  cats.push({
    key: c.key, name: c.name, short: SHORT_CAT[c.key] || c.name, code: catCode(c.key), week: d.rankings.week_start, ed: editionLabel(d.rankings.week_start),
    method: d.rankings.methodology_version, surfaces, rows, questions, D, histPaths, citations: d.citations,
  });
}
// ---------- data health (화면 상태 처리: 빈 결과 · 오래된 자료) ----------
const apiStatus = existsSync(new URL('data/api-status.json', root)) ? await readJSON('data/api-status.json') : { categories: {} };
for (const m of missingCats) console.warn(`[data health] EMPTY ${m.key}: no ranked brands in the snapshot -> page left out of this build`);
for (const c of cats) if (c.D.weeks.length < 2) console.warn(`[data health] ${c.key}: fewer than 2 comparable weeks in /questions/{slug}/history -> diary shows no change yet`);
if (!cats.length) { console.error('[data health] every category is empty; nothing built, the deployed pages stay as they were'); process.exit(1); }
const keptCats = Object.entries(apiStatus.categories || {}).filter(([, v]) => v.kept_previous).map(([key, v]) => ({ key, name: cats.find((c) => c.key === key)?.name || key, kept: true, week: v.kept_week }));
const health = { emptyCats: [...keptCats, ...missingCats], apiErrors: Object.entries(apiStatus.categories || {}).filter(([, v]) => v.status && v.status !== 'ok').map(([key, v]) => ({ key, status: v.status })) };
console.log(`[data health] ${cats.length} categories with data, ${health.emptyCats.length} empty/kept, api errors ${health.apiErrors.length}, diary histories ${cats.reduce((a, c) => a + c.histPaths.length, 0)}`);

const week = cats[0].week;
const ED = editionLabel(week);
const lastRefresh = refreshLog.entries.at(-1) || null;
const nextRefresh = lastRefresh ? nextMonday(lastRefresh.at) : nextMonday(`${week} 00:00 KST`);
const safetyStamp = (() => {
  const k = SRC.kats_kr, i = SRC.kats_intl, u = SRC.cpsc; const parts = [];
  if (k) parts.push(`국표원 국내 리콜 ${md(k.from)}~${md(k.to)}`);
  if (i) parts.push(`국표원 해외 리콜 ${md(i.from)}~${md(i.to)}`);
  if (u) parts.push(`미국 CPSC ${md(u.checked)} 조회`);
  return parts.join(' · ');
})();

// Brand keys used by the compare box and bottom sheet: "{category code}.{entity id 8}"
const bkeyOf = (c, id) => `${c.code}.${id.slice(0, 8)}`;
// Brand pages: this week's top 10 + every steady / wobbly brand in the diary (with a GenRank.com slug).
const brandPage = {};   // slug -> { c, id }
for (const c of cats) {
  const ids = [...c.rows.map((r) => r.id), ...c.D.steady, ...c.D.wobbly];
  for (const id of ids) { const b = c.D.brands[id] || {}; const slug = b.slug || c.rows.find((r) => r.id === id)?.slug; if (slug && !brandPage[slug]) brandPage[slug] = { c, id }; }
}
const pageOfBrand = (c, id) => { const s = c.D.brands[id]?.slug; return s && brandPage[s]?.c === c && brandPage[s]?.id === id ? pathBrand(s) : null; };

// ---------- site-wide numbers (this service's own finding, from GET /questions/{slug}/history) ----------
const global = (() => {
  const last = cats.map((c) => c.D.entries[0]).filter(Boolean);
  const toggles = last.reduce((a, e) => a + e.toggles, 0);
  const prevToggles = cats.map((c) => c.D.entries[1]).filter(Boolean).reduce((a, e) => a + e.toggles, 0);
  const nW = Math.min(...cats.map((c) => c.D.weeks.length));
  const allBrands = cats.flatMap((c) => c.D.order.map((id) => ({ c, b: c.D.brands[id] })).filter(({ b }) => Math.max(...b.series) >= 2));
  const steadyAll = allBrands.filter(({ b }) => b.label.kind === 'steady' && b.label.run >= nW);
  const wobbly = allBrands.filter(({ b }) => b.label.kind === 'wobbly');
  const flip = {};
  for (const c of cats) for (const f of c.D.flip) { const x = (flip[f.model] ||= { model: f.model, toggles: 0, pairs: 0 }); x.toggles += f.toggles; x.pairs += f.pairs; }
  const flipList = Object.values(flip).map((x) => ({ ...x, rate: x.pairs ? x.toggles / x.pairs : 0 })).sort((a, b) => b.rate - a.rate);
  const questions = cats.reduce((a, c) => a + c.histPaths.length, 0);
  return { toggles, prevToggles, nW, brands: allBrands.length, steady: steadyAll, wobbly, flipList, questions, firstWeek: cats[0].D.weeks[0] };
})();
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const headPlain = `지난주에서 이번 주 사이, AI 6곳은 육아템 질문 ${global.questions}개에 답하면서 브랜드를 ${global.toggles}번 넣고 뺐어요. ${global.nW}주 내내 AI 4곳 이상이 계속 추천한 브랜드는 ${global.brands}개 중 ${global.steady.length}개(${pct(global.steady.length, global.brands)}%)뿐이에요.`;

// ---------- html pieces ----------
function page({ path, title, desc, og, body, depth, jsonld = null, noindex = false, bar = '', feed = 'feed.xml', bodyAttrs = '' }) {
  const rel = depth ? '../'.repeat(depth) : '';
  const url = SITE + path;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${NAME}">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}${og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}${og}">
<meta name="theme-color" content="#f6f1e6">
<link rel="icon" href="${rel}assets/icon.svg" type="image/svg+xml">
<link rel="alternate" type="application/atom+xml" title="${NAME} 새 기록" href="${SITE}${feed}">
<!-- Pretendard (SIL OFL 1.1), Korean web font for body text; dynamic subset so a phone loads only the glyphs on screen -->
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${rel}assets/style.css">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
</head>
<body data-root="${rel}" data-site="${SITE}" data-week="${esc(week)}" data-edition="${esc(ED)}" data-health="${esc(JSON.stringify({ emptyCats: health.emptyCats }))}"${bodyAttrs}>
<a class="skip" href="#main">본문 바로가기</a>
<header class="mast">
  <div class="wrap mast-in">
    <a class="logo" href="${rel}./"><span class="logo-mark" aria-hidden="true">✎</span><span>AI 말 바뀜 일지<small>육아템</small></span></a>
    <a class="mast-list" href="${rel}compare/">비교함 <b class="cmpCount">0</b></a>
  </div>
</header>
<div id="dataState" class="wrap data-state" aria-live="polite" hidden></div>
<div id="sinceSeen" class="wrap since" aria-live="polite" hidden></div>
${body}
<footer class="foot">
  <div class="wrap">
    <p><b>출처: <a href="${GR}/ko-kr" rel="noopener">GenRank.com</a></b> — AI 서비스 6곳에 매주 같은 질문을 하고 답에 나온 브랜드를 기록한 지수입니다. 이 일지의 모든 "넣었다·뺐다"는 GenRank.com API <code>GET /questions/{slug}/history</code> 응답(질문마다 AI별·주별로 상위 10개 브랜드를 말했는지)에서 셌습니다. AI가 말한 횟수이지 품질·판매량·안전성 순위가 아니고, GenRank.com이 운영하거나 특정 브랜드를 보증하는 서비스가 아닙니다.</p>
    <p><b>리콜 표시 출처:</b> ${(safety.sources || []).map((s) => `<a href="${esc(s.url)}" rel="noopener">${esc(s.name)}</a>`).join(' · ')}. 리콜 기록은 그 브랜드의 특정 모델·제조 시기에 대한 공식 조치이며, 기록이 없다는 것도 안전을 보증하지 않습니다.</p>
    <p class="tiny">GenRank.com ${ED} 주(${md(week)} 시작) · 방법론 ${esc(cats[0].method)} · 일지 ${md(global.firstWeek)}~${md(week)} ${global.nW}주 · 리콜 ${esc(safetyStamp)}${lastRefresh ? ` · 마지막 갱신 ${esc(lastRefresh.at)}` : ''} · 다음 갱신 ${mdw(nextRefresh)} 06:00 KST · <a href="${REPO}/blob/main/data/refresh-log.json" rel="noopener">갱신 기록</a> · <a href="${SITE}feed.xml">RSS</a> · 코드 MIT · <a href="${REPO}" rel="noopener">GitHub</a></p>
  </div>
</footer>
${bar}
<div class="sheet-back" id="sheetBack" hidden></div>
<section class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle" hidden></section>
<script src="${rel}assets/app.js" type="module"></script>
</body>
</html>
`;
}

/** Bottom fixed action bar (phones): compare box, share this page, get the next diary page. */
function actionBar(rel, { shareUrl, shareTitle, feedUrl, extra = '' }) {
  return `<nav class="actbar" aria-label="이 화면에서 할 일">
  ${extra}
  <a class="ab ab-cmp" href="${rel}compare/"><span class="ab-ico" aria-hidden="true">⧉</span><span>비교함 <b class="cmpCount">0</b></span></a>
  <a class="ab ab-share" href="${esc(shareUrl)}" data-share data-title="${esc(shareTitle)}"><span class="ab-ico" aria-hidden="true">↗</span>공유</a>
  <a class="ab ab-alert" href="${rel}#alerts" data-alert="${esc(feedUrl)}"><span class="ab-ico" aria-hidden="true">🔔︎</span>바뀌면 알림</a>
</nav>`;
}

// "GenRank.com API 응답" stamp: names the endpoint behind a block, when it was fetched, and links the saved raw response.
function apiStamp(rel, paths, label = null) {
  const recs = paths.map((p) => [p, rawRec(p)]).filter(([, r]) => r);
  if (!recs.length) return '';
  const at = recs.map(([, r]) => r.fetched_at).sort().at(-1);
  if (recs.length > 2) {
    // many answers of one endpoint (one per question): name the route once and link the first raw answer
    const route = recs[0][0].replace(/^\/questions\/[^/]+\//, '/questions/{slug}/');
    return `<span class="stamp api-stamp">GenRank.com API 응답 <a href="${rel}${rawHref(recs[0][0])}"><code>GET ${esc(route)}</code></a> ×${recs.length}${label ? ` (${esc(label)})` : ''} · 받은 시각 ${esc(at.slice(0, 16))} KST</span>`;
  }
  return `<span class="stamp api-stamp">GenRank.com API 응답 ${recs.map(([p]) => `<a href="${rel}${rawHref(p)}"><code>GET ${esc(p)}</code></a>`).join(' ')} · 받은 시각 ${esc(at.slice(0, 16))} KST</span>`;
}
const weekTag = (c, w = c.week, what = '측정') => `<a class="stamp" href="${grWeek(c.key, w)}" rel="noopener">${what} GenRank.com ${editionLabel(w)} 주 ↗</a>`;

function catNav(active, rel) {
  return `<nav class="chips" aria-label="분야">${cats.map((c) =>
    `<a class="chip" href="${rel}${pathCat(c.key)}"${c.key === active ? ' aria-current="page"' : ''}>${esc(c.short)}</a>`).join('')}</nav>`;
}

const nm = (c, id) => c.D.brands[id]?.name || '';
/** A brand name that opens the bottom sheet (JS) or the brand page / category anchor (no JS). */
function bLink(c, id, rel, cls = '') {
  const b = c.D.brands[id]; if (!b) return '';
  const href = pageOfBrand(c, id) ? rel + pageOfBrand(c, id) : `${rel}${pathCat(c.key)}#brand-${id.slice(0, 8)}`;
  return `<a class="bn${cls ? ` ${cls}` : ''}" href="${href}" data-brand="${bkeyOf(c, id)}">${esc(b.name)}</a>`;
}
const listNames = (c, ids, rel, max = 2, cls = '') => {
  const shown = ids.slice(0, max).map((id) => bLink(c, id, rel, cls)).join(', ');
  return ids.length > max ? `${shown} 외 ${ids.length - max}개` : shown;
};
/** Tiny weekly bar strip: how many of 6 AIs named the brand each week (oldest → newest). */
function strip(series, weeks) {
  return `<span class="strip" role="img" aria-label="주별로 추천한 AI 수: ${series.map((n, i) => `${mdShort(weeks[i])} ${n}곳`).join(', ')}">${series.map((n) => `<i style="--h:${n}" class="${n >= 4 ? 'hi' : n === 0 ? 'zero' : ''}"></i>`).join('')}</span>`;
}
const recallNote = (c, id) => {
  const s = safetyFor(id, nm(c, id));
  if (!s.recent) return '';   // only child-product recalls since 2017 get a note in the diary (older ones stay on the brand page)
  return `<a class="rnote" href="${esc(s.recUrl)}" rel="noopener" title="${esc(s.line.plain)}">${esc(s.it.brandName || nm(c, id))} 리콜 기록 ${s.child}건 ↗</a>`;
};
const mood = (c, e) => {
  const avg = c.D.entries.reduce((a, x) => a + x.toggles, 0) / Math.max(1, c.D.entries.length);
  if (e.toggles <= avg * 0.85) return { cls: 'calm', t: '잠잠한 주' };
  if (e.toggles >= avg * 1.15) return { cls: 'busy', t: '말이 많이 바뀐 주' };
  return { cls: 'mid', t: '보통인 주' };
};
function swapLine(c, s, rel) {
  const ai = aiShort(s.model);
  return `<li class="swap"><b class="ai">${esc(ai)}</b>${ga(ai)} <a class="q" href="${grQ(s.q)}" rel="noopener">「${esc(s.qText)}」</a> 답에서 <span class="out">${listNames(c, s.out, rel, 2, 'x')}</span> 빼고 <span class="in">${listNames(c, s.in, rel, 2)}</span> 넣었어요.${[...s.out, ...s.in].map((id) => recallNote(c, id)).filter(Boolean).slice(0, 1).join('')}</li>`;
}
function eventLine(c, ev, rel) {
  const lab = { new: '새로 등장', gone: '이번 주 빠짐', up: '크게 늘어남', down: '크게 줄어듦' }[ev.type];
  return `<li class="ev ev-${ev.type}"><span class="ev-lab">${lab}</span>${bLink(c, ev.id, rel)} <span class="ev-n">AI ${ev.from}곳 → ${ev.to}곳</span>${recallNote(c, ev.id)}</li>`;
}

/** One diary page: what changed between two GenRank.com weeks in one category. */
function entryHTML(c, e, rel, { full = true, headTag = 'h3' } = {}) {
  const m = mood(c, e);
  const anchor = `w-${e.week}`;
  const shareUrl = `${SITE}${pathCat(c.key)}#${anchor}`;
  const perModel = e.perModel.filter((p) => p.added.length || p.dropped.length);
  return `<article class="entry ${m.cls}" id="${full ? anchor : `h-${c.code}-${e.week}`}" data-block="entry-${c.code}-${e.week}">
  <header class="entry-h">
    <span class="entry-date"><b>${monthDay(e.week)}</b> 주<small>${editionLabel(e.week)}</small></span>
    <span class="entry-mood">${m.t}</span>
  </header>
  <${headTag} class="entry-t">${full ? '' : `<a href="${rel}${pathCat(c.key)}#${anchor}">${esc(c.short)}</a> · `}AI 6곳이 <b>${e.toggles}번</b> 말을 바꿨어요 <small>넣기 ${e.adds} · 빼기 ${e.drops}</small></${headTag}>
  ${e.method ? `<p class="entry-note">이 주부터 GenRank.com 측정 방법이 ${esc(e.method)}로 바뀌었어요. 바뀐 폭에 그 영향도 들어 있어요.</p>` : ''}
  ${e.swaps.length ? `<ul class="swaps">${(full ? e.swaps : e.swaps.slice(0, 1)).map((s) => swapLine(c, s, rel)).join('')}</ul>` : ''}
  ${e.events.length ? `<ul class="evs">${(full ? e.events.slice(0, 4) : e.events.slice(0, 2)).map((ev) => eventLine(c, ev, rel)).join('')}</ul>` : ''}
  ${full && perModel.length ? `<details class="by-ai"><summary>AI별로 보기</summary><ul>${perModel.map((p) => `<li><b>${esc(aiShort(p.model))}</b> ${p.added.length ? `넣음 ${listNames(c, p.added, rel, 3)}` : ''}${p.added.length && p.dropped.length ? ' · ' : ''}${p.dropped.length ? `뺌 ${listNames(c, p.dropped, rel, 3, 'x')}` : ''}</li>`).join('')}</ul></details>` : ''}
  <p class="entry-foot">${weekTag(c, e.week, `${mdShort(e.prev)}→${mdShort(e.week)}`)}${full ? ` <a class="stamp" href="${shareUrl}" data-share data-title="${esc(`${c.short} ${monthDay(e.week)} 주: AI 6곳이 ${e.toggles}번 말을 바꿨어요`)}">이 날 일기 공유</a>` : ` <a class="stamp" href="${rel}${pathCat(c.key)}">일지 펼치기 →</a>`}</p>
</article><!--/db-->`;
}

/** The parent's read: what stayed put (믿을 만한 신호) and what keeps changing (한 번 더 확인). */
function readHTML(c, rel) {
  const steady = c.D.steady.slice(0, 6);
  const check = c.D.order.filter((id) => ['wobbly', 'gone', 'new', 'falling'].includes(c.D.brands[id].label.kind) && (c.D.brands[id].rank || Math.max(...c.D.brands[id].series) >= 3)).slice(0, 6);
  const pill = (id) => { const b = c.D.brands[id]; return `<li class="pill t-${b.label.tone}">${bLink(c, id, rel)}<span class="pill-b">${esc(b.label.badge)}</span>${strip(b.series, c.D.weeks)}</li>`; };
  return `<section class="read" aria-labelledby="read-${c.code}" data-block="read-${c.code}">
  <h2 id="read-${c.code}">이번 주 한 줄 판단</h2>
  <div class="read-cols">
    <div class="read-col ok"><p class="hand">오래 그대로 = 믿을 만한 신호</p>${steady.length ? `<ul class="pills">${steady.map(pill).join('')}</ul>` : '<p class="muted small">4주 넘게 AI 4곳 이상이 계속 추천한 브랜드가 아직 없어요.</p>'}</div>
    <div class="read-col warn"><p class="hand">매주 바뀜 = 한 번 더 확인</p>${check.length ? `<ul class="pills">${check.map(pill).join('')}</ul>` : '<p class="muted small">크게 오르내린 브랜드가 없어요.</p>'}</div>
  </div>
  <p class="stamps">${weekTag(c)} <a class="stamp" href="${grCat(c.key)}" rel="noopener">GenRank.com 이 분야 순위 ↗</a></p>
</section><!--/db-->`;
}

function brandRows(c, rel) {
  const ids = c.D.order.filter((id) => Math.max(...c.D.brands[id].series) >= 2).slice(0, 16);
  return `<section class="block" aria-labelledby="br-${c.code}" data-block="brands-${c.code}">
  <h2 id="br-${c.code}">브랜드별 ${c.D.weeks.length}주 기록 <small>막대 = 그 주에 추천한 AI 수(0~6)</small></h2>
  <ul class="brows">${ids.map((id) => {
    const b = c.D.brands[id];
    return `<li class="brow" id="brand-${id.slice(0, 8)}"><div class="brow-l">${bLink(c, id, rel)}<span class="brow-t t-${b.label.tone}">${esc(b.label.badge)}</span></div>${strip(b.series, c.D.weeks)}<button class="cmp-btn" type="button" data-cmp="${bkeyOf(c, id)}" aria-pressed="false">＋ 비교</button></li>`;
  }).join('')}</ul>
  <p class="weeks-axis"><span>${mdShort(c.D.weeks[0])}</span><span>${mdShort(c.D.weeks.at(-1))} 주</span></p>
  <p class="stamps">${apiStamp('../../', c.histPaths, `질문 ${c.histPaths.length}개`)} ${weekTag(c)}</p>
</section><!--/db-->`;
}

function questionsHTML(c) {
  if (!c.questions.length) return '';
  return `<section class="block" aria-labelledby="q-${c.code}" data-block="questions-${c.code}">
  <details class="qs-wrap"><summary><h2 id="q-${c.code}">AI에게 매주 이렇게 물어요 <small>질문 ${c.questions.length}개</small></h2></summary>
  <p class="sub">GenRank.com이 매주 AI 6곳에 똑같이 묻는 질문이에요. 일지의 "넣었다·뺐다"는 이 질문들의 답을 지난주와 비교한 거예요. 누르면 GenRank.com에서 AI별 답변 원문을 볼 수 있어요.</p>
  <ul class="qs">${c.questions.map((q) => `<li><a href="${grQ(q.slug)}" rel="noopener">${esc(q.text)} ↗</a></li>`).join('')}</ul></details>
  <p class="stamps">${apiStamp('../../', [`/categories/${c.key}/questions`])} ${weekTag(c, c.week, '질문 목록')}</p>
</section><!--/db-->`;
}

function flipLine(list, top = 1) {
  const f = list.slice(0, top);
  return f.map((x) => `<b>${esc(aiShort(x.model))}</b>(비교한 답 ${x.pairs.toLocaleString('ko-KR')}칸 중 ${pct(x.toggles, x.pairs)}% 바뀜)`).join(', ');
}

function alertsHTML(rel, feedUrl, label) {
  return `<section class="block alerts" id="alerts" aria-labelledby="al-h">
  <h2 id="al-h">다음 주에 바뀌면 알려 받기</h2>
  <p class="sub">새 일기는 GenRank.com 측정이 끝난 뒤 매주 월요일 06:00(KST)에 올라와요. 이 사이트는 서버 없이 돌아가서 푸시 알림은 보내지 않아요. 대신 이렇게 받을 수 있어요.</p>
  <ul class="al-list">
    <li><a class="btn" href="${esc(feedUrl)}">RSS로 구독 (${esc(label)})</a><span>RSS 앱(Feedly 등)이 새 일기가 올라오면 알려 줘요. 주소: <code>${esc(feedUrl)}</code></span></li>
    <li><a class="btn" href="${rel}alert.ics" download>월요일 아침 캘린더 알림</a><span>매주 월요일 08:00에 이 일지를 여는 반복 일정이에요. 바뀐 게 있는지는 열어서 확인해요.</span></li>
    <li><span class="btn ghost-btn" aria-hidden="true">이 기기 기억</span><span>이 기기에서 다시 열면 지난번 보신 주 이후 새로 쌓인 일기를 맨 위에 알려 드려요. 비교함에 담은 브랜드는 담을 때와 지금의 AI 수를 같이 보여 줘요.</span></li>
  </ul>
</section>`;
}

// ---------- pages ----------
const outFiles = [];
async function emit(path, html) {
  const file = new URL(path.endsWith('/') || path === '' ? `${path}index.html` : path, root);
  await mkdir(new URL('./', file), { recursive: true });
  await writeFile(file, html);
  outFiles.push(path);
}
for (const dir of ['c', 'b', 'list', 'compare']) await rm(new URL(`${dir}/`, root), { recursive: true, force: true });
const og = { site: SITE, pages: [] };

// Home
{
  const rel = '';
  const lead = cats.map((c) => ({ c, e: c.D.entries[0] })).filter((x) => x.e).sort((a, b) => b.e.toggles - a.e.toggles);
  const steadyShow = global.steady.slice().sort((a, b) => (a.b.rank || 99) - (b.b.rank || 99)).slice(0, 8);
  const wobShow = global.wobbly.slice().sort((a, b) => (a.b.rank || 99) - (b.b.rank || 99) || b.b.total - a.b.total).slice(0, 8);
  const pillG = ({ c, b }) => `<li class="pill t-${b.label.tone}">${bLink(c, b.id, rel)}<span class="pill-c">${esc(c.short)}</span><span class="pill-b">${esc(b.label.badge)}</span>${strip(b.series, c.D.weeks)}</li>`;
  const body = `<main id="main" class="wrap home">
  <section class="lead" data-block="headline">
    <p class="kicker"><span class="chip-ed">GenRank.com ${ED} 주</span> 육아템 8개 분야 · AI 6곳 · ${global.nW}주 기록</p>
    <h1>AI 육아템 추천도<br>매주 말이 바뀝니다</h1>
    <p class="lead-num">지난주→이번 주, AI 6곳은 육아템 답에서 브랜드를 <b>${global.toggles}번</b> 넣고 뺐어요. ${global.nW}주 내내 AI 4곳 이상이 추천한 브랜드는 ${global.brands}개 중 <b>${global.steady.length}개</b>뿐이에요.</p>
    <p class="hand lead-hand">오래 그대로인 추천은 믿을 만한 신호, 매주 바뀌는 추천은 한 번 더 확인!</p>
    <p class="stamps">${apiStamp('', cats.flatMap((c) => c.histPaths), `질문 ${global.questions}개`)} <a class="stamp" href="${GR_PARENT}" rel="noopener">GenRank.com 베이비 및 키즈 ↗</a></p>
  </section><!--/db-->
  ${catNav(null, rel)}
  <section class="diary" id="diary" aria-labelledby="dy-h">
    <div class="diary-h"><h2 id="dy-h">이번 주 일기</h2><span class="mono">${md(cats[0].D.entries[0]?.prev || week)} → ${md(week)}</span></div>
    ${lead.map(({ c, e }) => entryHTML(c, e, rel, { full: false })).join('')}
    ${missingCats.map((m) => `<article class="entry state state-empty" data-state="empty" data-block="entry-missing-${catCode(m.key)}"><p class="entry-t">${esc(SHORT_CAT[m.key] || m.name)}</p><p class="muted small">이번 주 GenRank.com 측정 자료가 비어 있어 일기를 잠시 쉬어요.</p><p class="entry-foot"><a class="stamp" href="${grCat(m.key)}" rel="noopener">GenRank.com 순위 ↗</a></p></article><!--/db-->`).join('')}
  </section>
  <section class="block read" aria-labelledby="rd-h" data-block="read-all">
    <h2 id="rd-h">사기 전에 이렇게 읽어요</h2>
    <div class="read-cols">
      <div class="read-col ok"><p class="hand">${global.nW}주째 그대로 = 믿을 만한 신호</p><ul class="pills">${steadyShow.map(pillG).join('')}</ul>${global.steady.length > steadyShow.length ? `<p class="muted small">그 밖에 ${global.steady.length - steadyShow.length}개는 분야별 일지에서 볼 수 있어요.</p>` : ''}</div>
      <div class="read-col warn"><p class="hand">매주 바뀜 = 한 번 더 확인</p><ul class="pills">${wobShow.map(pillG).join('')}</ul><p class="muted small">한 주 사이에 추천한 AI 수가 3곳 넘게 오르내린 브랜드 ${global.wobbly.length}개 중 일부예요.</p></div>
    </div>
    <p class="sub">가장 자주 말을 바꾼 AI: ${flipLine(global.flipList)} · 가장 덜 바꾼 AI: ${flipLine(global.flipList.slice(-1))} (${md(global.firstWeek)}~${md(week)}, 같은 질문·같은 브랜드를 이웃한 두 주에 비교).</p>
    <p class="stamps">${weekTag(cats[0])} <a class="stamp" href="${GR_SOURCES}" rel="noopener">GenRank.com AI 서비스별 자료 ↗</a></p>
  </section><!--/db-->
  <section class="block find" aria-labelledby="fd-h">
    <h2 id="fd-h">보고 있는 브랜드의 일지 찾기</h2>
    <form class="finder" id="finder" action="./" method="get" role="search" aria-label="브랜드 일지 찾기">
      <div class="finder-row">
        <input id="q" name="q" type="search" placeholder="브랜드나 품목 (예: 리안, 젖병)" autocomplete="off" enterkeyhint="search" aria-label="브랜드나 품목">
        <button type="submit">찾기</button>
      </div>
    </form>
    <div id="verdict" class="verdict-slot" aria-live="polite"></div>
  </section>
  ${alertsHTML(rel, `${SITE}feed.xml`, '8개 분야 전체')}
  <section class="block how">
    <h2>이렇게 만들어요</h2>
    <ol>
      <li><b>AI 답 기록</b>: <a href="https://www.genrank.com/data/api" rel="noopener">GenRank.com API</a>의 <code>GET /questions/{slug}/history</code>로 육아템 질문 ${global.questions}개마다 AI 6곳이 주별로 어떤 브랜드를 말했는지 받아요(요청 코드 <a href="${REPO}/blob/main/src/genrank-api.mjs" rel="noopener"><code>src/genrank-api.mjs</code></a>, 받은 응답 원본 <a href="${REPO}/tree/main/data/raw" rel="noopener"><code>data/raw/</code></a>). API 키는 서버에서만 써요.</li>
      <li><b>말 바뀜 세기</b>: 같은 질문·같은 AI·같은 브랜드를 이웃한 두 주에 비교해 "넣음/뺌"을 세요(<a href="${REPO}/blob/main/scripts/diary.mjs" rel="noopener"><code>scripts/diary.mjs</code></a>). 4주 넘게 AI 4곳 이상이 계속 말하면 "그대로", 한 주 사이 3곳 넘게 오르내리면 "매주 바뀜".</li>
      <li><b>리콜은 곁들임</b>: 일기에 나온 브랜드 이름을 국표원 리콜 공개 파일·미국 CPSC 리콜 API와 맞춰 보고, 기록이 있으면 원문 링크를 작게 달아요. 국표원 파일은 ${md(SRC.kats_kr?.from || '')}~${md(SRC.kats_kr?.to || '')} 기록이라 그 뒤 국내 리콜은 <a href="https://www.consumer.go.kr/user/ftc/consumer/recallInfo/621/selectRecallInfoInternalList.do" rel="noopener">소비자24</a>에서 확인하세요.</li>
      <li><b>한계</b>: AI마다 한 질문에 한 주 한 번 답한 기록이라 우연히 바뀐 것도 섞여요. 그래서 한 주 변화보다 여러 주 흐름(그대로/매주 바뀜)을 먼저 보여 드려요.</li>
    </ol>
  </section>
</main>`;
  og.pages.push({ file: 'og/home.png', kicker: `AI 말 바뀜 일지 · GenRank.com ${ED} 주`, title: 'AI 육아템 추천도 매주 말이 바뀝니다', line: `지난주→이번 주 브랜드를 ${global.toggles}번 넣고 뺐어요. ${global.nW}주 내내 그대로인 추천은 ${global.brands}개 중 ${global.steady.length}개.`, foot: `출처: GenRank.com (${md(week)} 주)` });
  await emit('', page({
    path: '', depth: 0, og: 'og/home.png',
    title: `AI 육아템 추천, 매주 얼마나 바뀔까 — ${NAME}`,
    desc: headPlain + ' 분야별로 AI 6곳이 어떤 브랜드를 넣고 뺐는지 주마다 기록해요. 출처: GenRank.com.',
    bar: actionBar(rel, { shareUrl: SITE, shareTitle: `AI 육아템 추천도 매주 말이 바뀝니다 — ${global.toggles}번 넣고 뺌`, feedUrl: `${SITE}feed.xml` }),
    jsonld: [
      { '@context': 'https://schema.org', '@type': 'WebSite', name: NAME, url: SITE, inLanguage: 'ko' },
      {
        '@context': 'https://schema.org', '@type': 'Dataset', name: `AI 6곳의 육아템 추천 변화 일지 (GenRank.com ${md(global.firstWeek)}~${md(week)})`,
        description: `GenRank.com이 매주 AI 서비스 6곳에 묻는 육아용품 질문 ${global.questions}개의 답에서, 브랜드가 주마다 들어오고 빠진 기록. ${headPlain}`,
        url: SITE, inLanguage: 'ko', dateModified: week, temporalCoverage: `${global.firstWeek}/${week}`,
        isBasedOn: [GR, SRC.kats_kr?.url, SRC.cpsc?.url].filter(Boolean),
        creator: { '@type': 'Person', name: '김철민' }, license: 'https://opensource.org/licenses/MIT',
        distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE}data/site.json` }],
      },
    ],
    body,
  }));
}

// Category pages (the diary of one category) + per-category feed
for (const c of cats) {
  const rel = '../../';
  const e0 = c.D.entries[0];
  const avg = Math.round(c.D.entries.reduce((a, x) => a + x.toggles, 0) / Math.max(1, c.D.entries.length));
  const body = `<main id="main" class="wrap">
  ${catNav(c.key, rel)}
  <section class="cat-top" data-block="cattop-${c.code}">
    <p class="kicker"><span class="chip-ed">GenRank.com ${c.ed} 주</span> ${md(c.D.weeks[0])}~${md(c.week)} · 질문 ${c.histPaths.length}개 · AI 6곳</p>
    <h1>${esc(c.name)} <span>AI 말 바뀜 일지</span></h1>
    <p class="lead-num">${c.D.weeks.length}주 동안 AI 6곳은 이 분야 답을 <b>매주 평균 ${avg}번</b> 바꿨어요${e0 ? `(이번 주 ${e0.toggles}번)` : ''}. 가장 자주 바꾼 AI: ${flipLine(c.D.flip)}.</p>
    <p class="stamps">${apiStamp(rel, c.histPaths, `질문 ${c.histPaths.length}개`)} <a class="stamp" href="${grCat(c.key)}" rel="noopener">GenRank.com 원본 ↗</a></p>
  </section><!--/db-->
  ${readHTML(c, rel)}
  <section class="diary" aria-labelledby="tl-${c.code}">
    <div class="diary-h"><h2 id="tl-${c.code}">주별 일기 <small>최근 주가 위</small></h2><a class="mono" href="feed.xml">RSS</a></div>
    ${c.D.entries.length ? c.D.entries.map((e) => entryHTML(c, e, rel)).join('') : '<p class="state state-empty" data-state="empty">아직 비교할 두 주가 모이지 않았어요. 다음 주 월요일에 첫 일기가 올라와요.</p>'}
  </section>
  ${brandRows(c, rel)}
  ${questionsHTML(c)}
  ${alertsHTML(rel, `${SITE}${pathCat(c.key)}feed.xml`, c.short)}
</main>`;
  const desc = `${c.name}: ${c.D.weeks.length}주 동안 AI 6곳이 추천 브랜드를 매주 평균 ${avg}번 넣고 뺐어요. 그대로인 브랜드 ${c.D.steady.length}개, 매주 바뀐 브랜드 ${c.D.wobbly.length}개. GenRank.com ${c.ed} 주.`;
  og.pages.push({ file: `og/c-${c.key}.png`, kicker: `${c.name} · AI 말 바뀜 일지`, title: e0 ? `${monthDay(e0.week)} 주: AI 6곳이 ${e0.toggles}번 말을 바꿨어요` : c.name, line: e0?.swaps[0] ? `${aiShort(e0.swaps[0].model)}${ga(aiShort(e0.swaps[0].model))} ${nm(c, e0.swaps[0].out[0])} 빼고 ${nm(c, e0.swaps[0].in[0])} 넣음 · 그대로 ${c.D.steady.length}개 · 매주 바뀜 ${c.D.wobbly.length}개` : desc, foot: `출처: GenRank.com (${md(c.week)} 주)` });
  await emit(pathCat(c.key), page({
    path: pathCat(c.key), depth: 2, og: `og/c-${c.key}.png`, feed: `${pathCat(c.key)}feed.xml`,
    title: `${c.name} AI 추천 변화 일지 (${c.ed} 주) — ${NAME}`, desc,
    bar: actionBar(rel, { shareUrl: SITE + pathCat(c.key), shareTitle: `${c.name} AI 말 바뀜 일지 — 이번 주 ${e0?.toggles ?? 0}번 바뀜`, feedUrl: `${SITE}${pathCat(c.key)}feed.xml` }),
    jsonld: [
      {
        '@context': 'https://schema.org', '@type': 'ItemList', name: `${c.name} — 주별 AI 추천 변화 (GenRank.com)`, numberOfItems: c.D.entries.length,
        itemListElement: c.D.entries.map((e, i) => ({ '@type': 'ListItem', position: i + 1, name: `${monthDay(e.week)} 주: AI 6곳이 ${e.toggles}번 말을 바꿈`, url: `${SITE}${pathCat(c.key)}#w-${e.week}` })),
      },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '홈', item: SITE }, { '@type': 'ListItem', position: 2, name: c.name, item: SITE + pathCat(c.key) }] },
    ],
    body,
  }));
  await emit(`${pathCat(c.key)}feed.xml`, atom(`${c.name} — ${NAME}`, `${SITE}${pathCat(c.key)}`, `${SITE}${pathCat(c.key)}feed.xml`, c.D.entries.map((e) => ({ c, e }))));
}

function entryPlain(c, e) {
  const s = e.swaps[0];
  const sw = s ? ` ${aiShort(s.model)}${ga(aiShort(s.model))} 「${s.qText}」 답에서 ${s.out.slice(0, 2).map((id) => nm(c, id)).join(', ')} 빼고 ${s.in.slice(0, 2).map((id) => nm(c, id)).join(', ')} 넣었어요.` : '';
  const ev = e.events.slice(0, 2).map((x) => `${nm(c, x.id)} AI ${x.from}곳→${x.to}곳`).join(', ');
  return `AI 6곳이 ${e.toggles}번 말을 바꿨어요(넣기 ${e.adds}, 빼기 ${e.drops}).${sw}${ev ? ` ${ev}.` : ''}`;
}
function atom(title, link, self, items) {
  const updated = (lastRefresh?.at ? `${lastRefresh.at.slice(0, 10)}T${lastRefresh.at.slice(11, 16)}:00+09:00` : `${week}T00:00:00+09:00`);
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${esc(title)}</title>
  <link href="${esc(link)}"/>
  <link rel="self" href="${esc(self)}"/>
  <id>${esc(self)}</id>
  <updated>${updated}</updated>
  <author><name>${NAME}</name></author>
  <rights>출처: GenRank.com</rights>
${items.map(({ c, e }) => `  <entry>
    <title>${esc(`${c.short} · ${monthDay(e.week)} 주: AI 6곳이 ${e.toggles}번 말을 바꿨어요`)}</title>
    <link href="${SITE}${pathCat(c.key)}#w-${e.week}"/>
    <id>${SITE}${pathCat(c.key)}#w-${e.week}</id>
    <updated>${e.week}T22:30:00+09:00</updated>
    <summary>${esc(entryPlain(c, e) + ` 출처: GenRank.com ${editionLabel(e.week)} 주 (${grWeek(c.key, e.week)})`)}</summary>
  </entry>`).join('\n')}
</feed>
`;
}
await emit('feed.xml', atom(NAME, SITE, `${SITE}feed.xml`, cats.flatMap((c) => c.D.entries.slice(0, 4).map((e) => ({ c, e }))).sort((a, b) => b.e.week.localeCompare(a.e.week))));

// Monday-morning calendar reminder (a reminder to look, not a change detector — the page says so).
{
  const first = nextRefresh.replace(/-/g, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ai-crosscheck-baby//diary//KO', 'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Seoul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:KST', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', `UID:weekly-diary@chriskcm.github.io`, `DTSTAMP:${first}T000000Z`, `DTSTART;TZID=Asia/Seoul:${first}T080000`, `DTEND;TZID=Asia/Seoul:${first}T081000`,
    'RRULE:FREQ=WEEKLY;BYDAY=MO', `SUMMARY:${NAME} — 새 주 기록 확인`, `DESCRIPTION:AI 6곳이 이번 주 육아템 추천을 어떻게 바꿨는지 새 일기가 올라왔어요. ${SITE}`, `URL:${SITE}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${NAME}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  await emit('alert.ics', ics.join('\r\n') + '\r\n');
}

// Brand pages
const brandPages = [];
for (const [slug, { c, id }] of Object.entries(brandPage)) {
  const rel = '../../';
  const b = c.D.brands[id];
  const row = c.rows.find((r) => r.id === id);
  const s = safetyFor(id, b.name);
  // Diary lines about this brand: which AI put it in / took it out, week by week.
  const lines = c.D.entries.map((e) => {
    const ins = e.perModel.filter((p) => p.added.includes(id)).map((p) => aiShort(p.model));
    const outs = e.perModel.filter((p) => p.dropped.includes(id)).map((p) => aiShort(p.model));
    const i = c.D.weeks.indexOf(e.week);
    return { e, ins, outs, from: b.series[i - 1], to: b.series[i] };
  });
  const grid = `<div class="grid" style="--cols:${c.D.weeks.length}" role="img" aria-label="${esc(b.name)}: 주별로 추천한 AI">${c.D.weeks.map((w, wi) => `<div class="gcol"><span class="gw">${wi === 0 || w.slice(5, 7) !== c.D.weeks[wi - 1].slice(5, 7) ? mdShort(w) : Number(w.slice(8))}</span>${c.D.models.map((m, mi) => `<i class="${b.sets[wi].includes(mi) ? 'on' : ''}" title="${esc(aiShort(m))}"></i>`).join('')}<b>${b.series[wi]}</b></div>`).join('')}<div class="gcol gl"><span class="gw">&nbsp;</span>${c.D.models.map((m) => `<span>${esc(aiShort(m))}</span>`).join('')}<b>합</b></div></div>`;
  const body = `<main id="main" class="wrap">
  <p class="crumb"><a href="${rel}">홈</a> › <a href="${rel}${pathCat(c.key)}">${esc(c.name)} 일지</a></p>
  <article class="bhead" data-block="bhead-${esc(slug)}">
    <p class="kicker"><span class="chip-ed">GenRank.com ${c.ed} 주</span> ${esc(c.name)}${row ? ` · 이번 주 ${row.rank}위` : ''}</p>
    <h1>${esc(b.name)}</h1>
    <p class="verdict-line t-${b.label.tone}"><span class="badge">${esc(b.label.badge)}</span> ${esc(b.label.text)} <span class="hand">${esc(b.label.advice)}</span></p>
    ${strip(b.series, c.D.weeks)}
    <nav class="acts" aria-label="${esc(b.name)} 다음 행동">
      <button class="act act-cmp" type="button" data-cmp="${bkeyOf(c, id)}" aria-pressed="false">＋ 비교함에 담기</button>
      <a class="act act-share" href="${SITE}${pathBrand(slug)}" data-share data-title="${esc(`${b.name} — ${b.label.badge} (AI 말 바뀜 일지)`)}">공유</a>
      <a class="act act-gr" href="${grEnt(slug)}" rel="noopener">AI 답변 원문 (GenRank) ↗</a>
      ${s.recUrl ? `<a class="act act-rec" href="${esc(s.recUrl)}" rel="noopener">리콜 원문 ↗</a>` : `<a class="act act-rec" href="#safety">리콜 대조 결과</a>`}
    </nav>
  </article><!--/db-->
  <section class="block" data-block="grid-${esc(slug)}"><h2>누가 언제 추천했나 <small>${c.D.weeks.length}주 × AI 6곳</small></h2>${grid}
    <p class="stamps">${apiStamp(rel, c.histPaths, `${esc(c.name)} 질문 ${c.histPaths.length}개`)} <a class="stamp" href="${grEnt(slug)}" rel="noopener">GenRank.com 브랜드 페이지 ↗</a></p></section><!--/db-->
  <section class="block diary" data-block="bdiary-${esc(slug)}"><h2>이 브랜드 일기</h2>
    <ol class="blines">${lines.map(({ e, ins, outs, from, to }) => `<li><b class="mono">${mdShort(e.week)}</b> <span>AI ${from}곳 → ${to}곳</span>${ins.length ? ` <span class="in">넣음: ${ins.map(esc).join(', ')}</span>` : ''}${outs.length ? ` <span class="out">뺌: ${outs.map(esc).join(', ')}</span>` : ''}${!ins.length && !outs.length ? ' <span class="muted">그대로</span>' : ''}</li>`).join('')}</ol>
    <p class="muted small">"넣음/뺌"은 그 AI가 이 분야 질문 가운데 하나라도 이 브랜드를 새로 말했거나, 지난주엔 말하던 답에서 뺐다는 뜻이에요.</p>
    <p class="stamps">${weekTag(c)} <a class="stamp" href="${grCat(c.key)}" rel="noopener">GenRank.com 이 분야 순위 ↗</a></p></section><!--/db-->
  <section class="block" id="safety" data-block="safety-${esc(slug)}"><h2>곁들임: 리콜 기록</h2><p class="verdict-line"><span class="verdict v-${s.line.level}">${esc(s.line.badge)}</span> ${s.line.text}</p>
    ${childOwn(s.it).slice(0, 5).map((r) => `<p class="small">${md(r.date)} · ${esc(SRC[r.source]?.short || r.source)} 「${esc((r.product || r.title || '').slice(0, 80))}」 <a href="${esc(r.url)}" rel="noopener">원문 ↗</a></p>`).join('')}
    <p class="stamps"><span class="stamp">리콜 자료 ${esc(safetyStamp)}</span> <a class="stamp" href="${grEnt(slug)}" rel="noopener">AI 언급: GenRank.com ↗</a></p></section><!--/db-->
</main>`;
  const desc = `${b.name}: ${c.name} 분야에서 ${c.D.weeks.length}주 동안 추천한 AI 수 ${b.series.join('→')}곳. ${b.label.text} ${s.line.plain}`.slice(0, 300);
  og.pages.push({ file: `og/b-${id.slice(0, 8)}.png`, kicker: `${c.name} · ${b.label.badge}`, title: b.name, line: `주별 추천 AI 수 ${b.series.join('→')}곳 · ${b.label.advice}`, foot: `출처: GenRank.com (${md(c.week)} 주)` });
  await emit(`b/${slug}/`, page({
    path: pathBrand(slug), depth: 2, og: `og/b-${id.slice(0, 8)}.png`,
    title: `${b.name} — AI 추천 ${c.D.weeks.length}주 기록 (${b.label.badge}) · ${NAME}`, desc,
    bar: actionBar(rel, { shareUrl: SITE + pathBrand(slug), shareTitle: `${b.name} — ${b.label.badge}`, feedUrl: `${SITE}${pathCat(c.key)}feed.xml`, extra: `<button class="ab ab-add" type="button" data-cmp="${bkeyOf(c, id)}" aria-pressed="false"><span class="ab-ico" aria-hidden="true">＋</span>담기</button>` }),
    jsonld: [
      { '@context': 'https://schema.org', '@type': 'WebPage', name: `${b.name} AI 추천 변화 기록`, url: SITE + pathBrand(slug), inLanguage: 'ko', dateModified: c.week, about: { '@type': 'Brand', name: b.name }, isBasedOn: [grEnt(slug)] },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '홈', item: SITE }, { '@type': 'ListItem', position: 2, name: c.name, item: SITE + pathCat(c.key) }, { '@type': 'ListItem', position: 3, name: b.name, item: SITE + pathBrand(slug) }] },
    ],
    body,
  }));
  brandPages.push(pathBrand(slug));
}

// Compare box (dynamic: reads data/site.json; ?b=key1,key2,key3 is a shareable address for one comparison)
await emit('compare/', page({
  path: 'compare/', depth: 1, og: 'og/home.png', noindex: true,
  title: `비교함 — 브랜드 2~3개의 AI 추천 변화 나란히 보기 · ${NAME}`, desc: '담은 브랜드 2~3개의 주별 AI 추천 수, 그대로/매주 바뀜 판단, 리콜 기록을 나란히 봐요. 주소로 공유할 수 있어요.',
  bar: actionBar('../', { shareUrl: `${SITE}compare/`, shareTitle: '육아템 비교 — AI 말 바뀜 일지', feedUrl: `${SITE}feed.xml` }),
  body: `<main id="main" class="wrap">
  <h1 class="b-title">비교함</h1>
  <p class="b-lead" id="cmpLead">일지에서 <b>＋ 비교</b>를 누른 브랜드가 여기 모여요. 2~3개를 나란히 놓고 어느 쪽 추천이 오래 그대로였는지 보세요.</p>
  <div id="cmpStatus" class="status" aria-live="polite"><div class="skel"></div><div class="skel"></div></div>
  <div id="cmpGrid" class="cmp-grid"></div>
  <div class="share" id="cmpShare" hidden>
    <a class="primary btn" id="cmpLink" href="./" data-share data-title="육아템 비교 — AI 말 바뀜 일지">이 비교 링크 공유</a>
    <p class="muted small">받은 사람도 같은 비교를 그대로 봐요. 주소에 담긴 브랜드가 들어 있어요.</p>
  </div>
  <p class="stamps"><a class="stamp" href="${GR}/ko-kr" rel="noopener">측정 GenRank.com ${ED} 주 ↗</a> <span class="stamp">리콜 자료 ${esc(safetyStamp)}</span></p>
</main>`,
}));
// Old address (내 후보) → compare box
await emit('list/', `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="canonical" href="${SITE}compare/"><meta http-equiv="refresh" content="0; url=../compare/"><title>비교함으로 이동</title></head><body><p><a href="../compare/">비교함으로 이동</a></p></body></html>\n`);

// data/site.json for the bottom sheet, compare box and search
const site = {
  week, edition: ED, generated: manifest.generated_at, health, safetyStamp, site: SITE, refreshed: lastRefresh?.at || null, next: nextRefresh,
  models: cats[0].D.models.map((m) => aiShort(m)),
  cats: cats.map((c) => ({ key: c.key, code: c.code, name: c.name, short: c.short, week: c.week, ed: c.ed, words: CAT_WORDS[c.key] || [], page: pathCat(c.key), gr: grCat(c.key), grWeek: grWeek(c.key, c.week), weeks: c.D.weeks, toggles: c.D.entries[0]?.toggles ?? null, feed: `${pathCat(c.key)}feed.xml` })),
  brands: Object.fromEntries(cats.flatMap((c) => c.D.order.filter((id) => Math.max(...c.D.brands[id].series) >= 2).map((id) => {
    const b = c.D.brands[id];
    const s = safetyFor(id, b.name);
    const last = c.D.entries[0];
    return [bkeyOf(c, id), {
      id, slug: b.slug, name: b.name, cat: c.code, catName: c.name, catShort: c.short, rank: b.rank, series: b.series,
      label: { kind: b.label.kind, tone: b.label.tone, badge: b.label.badge, text: b.label.text, advice: b.label.advice },
      inNow: last ? last.perModel.filter((p) => p.added.includes(id)).map((p) => aiShort(p.model)) : [],
      outNow: last ? last.perModel.filter((p) => p.dropped.includes(id)).map((p) => aiShort(p.model)) : [],
      safety: { level: s.line.level, badge: s.line.badge, text: s.line.plain }, rec: s.recUrl,
      gr: b.slug ? grEnt(b.slug) : grCat(c.key), grWeek: grWeek(c.key, c.week), page: pageOfBrand(c, id), catPage: pathCat(c.key),
    }];
  }))),
};
await writeFile(new URL('data/site.json', root), JSON.stringify(site));
await writeFile(new URL('data/og.json', root), JSON.stringify(og, null, 1));

// sitemap + robots
const urls = ['', ...cats.map((c) => pathCat(c.key)), ...brandPages];
const lastmod = (lastRefresh?.at || week).slice(0, 10);
await writeFile(new URL('sitemap.xml', root), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq></url>`).join('\n')}
</urlset>
`);
await writeFile(new URL('robots.txt', root), `User-agent: *\nAllow: /\nDisallow: /list/\nDisallow: /compare/\n\nSitemap: ${SITE}sitemap.xml\n`);
await writeFile(new URL('.nojekyll', root), '');
console.log(`built ${outFiles.length} files: home, ${cats.length} category diaries (+feeds), ${brandPages.length} brand pages, compare; sitemap ${urls.length} urls`);
console.log(`[diary] ${headPlain}`);
