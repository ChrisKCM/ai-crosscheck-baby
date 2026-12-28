// Prerenders the site from the weekly snapshot: every number and brand is in the first HTML.
//   node scripts/build.mjs
// Inputs : data/manifest.json, data/categories/*.json (GenRank.com API v2), data/safety/safety.json (recall join),
//          data/refresh-log.json (when the data was last refreshed)
// Outputs: index.html, c/{key}/index.html, b/{slug}/index.html, list/index.html, data/site.json,
//          data/og.json (text for scripts/make-assets.py), sitemap.xml, robots.txt
// Every block that shows data carries data-block and ends with <!--/db-->; scripts/test-calc.mjs checks that
// each one links to a GenRank.com page.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { rawName, rawHref } from '../src/genrank-api.mjs';
import { agreement, shareCells, moveOf, rankSeries, typeShares, spread, summarize, isFew, isAll, fewMax } from '../assets/calc.js';
import { sameLine } from './safety-match.mjs';
import { headlineFor, safetyLine, globalFact, childOwn, RECENT_FROM } from './headline.mjs';
import { editionLabel, nextMonday } from './weeks.mjs';

const root = new URL('../', import.meta.url);
const SITE = 'https://chriskcm.github.io/ai-crosscheck-baby/';
const REPO = 'https://github.com/ChrisKCM/ai-crosscheck-baby';
const GR = 'https://www.genrank.com';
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
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const mdw = (iso) => `${md(iso)}(${DOW[new Date(`${iso}T00:00:00Z`).getUTCDay()]})`;
const SHORT_CAT = {
  'products-baby-nursery': '아기침대·가구', 'products-baby-safety': '베이비 모니터', 'products-baby-clothing': '유아동 의류',
  'products-baby-care': '스킨케어·목욕', 'products-baby-strollers': '유모차·카시트', 'products-baby-feeding': '수유·이유',
  'products-baby-diapering': '기저귀·물티슈', 'products-baby-toys': '장난감',
};
// Words a parent types for a category (search on the home page).
const CAT_WORDS = {
  'products-baby-nursery': ['아기침대', '침대', '범퍼침대', '가구', '수납장', '옷장', '아기침대·가구'],
  'products-baby-safety': ['베이비 모니터', '모니터', '홈캠', '안전문', '안전용품', '카메라'],
  'products-baby-clothing': ['의류', '옷', '유아복', '내복', '신발', '아동복'],
  'products-baby-care': ['스킨케어', '로션', '크림', '목욕', '바디워시', '선크림'],
  'products-baby-strollers': ['유모차', '카시트', '절충형', '디럭스', '휴대용 유모차', '쌍둥이 유모차'],
  'products-baby-feeding': ['수유', '젖병', '소독기', '분유제조기', '유축기', '이유식', '하이체어'],
  'products-baby-diapering': ['기저귀', '물티슈', '팬티형'],
  'products-baby-toys': ['장난감', '완구', '블록', '사운드북', '아기 장난감'],
};

// ---------- model ----------
const cats = [];
for (const c of manifest.categories) {
  const d = await readJSON(`data/categories/${c.key}.json`);
  const rows = d.rankings?.rankings || [];
  const surfaces = d.matrix?.surfaces || [];
  const mrow = Object.fromEntries((d.matrix?.rows || []).map((r) => [r.id, r]));
  const items = rows.map((r) => {
    const m = mrow[r.id];
    const a = m ? agreement(m) : { count: 0, of: surfaces.length };
    const bkey = safety.entityBrand?.[r.id] ?? null;
    const sb = bkey ? safety.brands[bkey] : null;
    const recs = (sb?.records || []).map((x) => ({ ...x, same: sameLine(r.name, brandByKey[bkey] || {}, x) }));
    const series = rankSeries(d.history, r.id);
    return {
      id: r.id, slug: r.slug, name: r.name, rank: r.rank, prev: r.previous_rank, move: moveOf(r), score: r.score,
      agree: a, all: isAll(a), few: isFew(a), split: m ? spread(m) >= 0.45 && !isFew(a) : false,
      cells: m ? shareCells(m, surfaces) : [], series, trend4: series.slice(-4),
      brandKey: bkey, brandName: sb?.name || brandByKey[bkey]?.name || null, safety: sb ? { ...sb.summary, more: sb.more } : null, recs,
    };
  });
  const questions = (d.questions?.questions || []).filter((q) => q.status === 'active' && !q.region_id);
  cats.push({
    key: c.key, name: c.name, short: SHORT_CAT[c.key] || c.name, week: d.rankings.week_start, prevWeek: d.rankings.previous_week,
    ed: editionLabel(d.rankings.week_start),
    method: d.rankings.methodology_version, window: d.matrix?.window, total: d.detail?.category?.brands ?? c.brands,
    surfaces, items, sum: summarize(rows, mrow), citations: d.citations, questions, histWeeks: (d.history?.weeks || []).map((w) => w.week_start),
  });
}
// ---------- data health (화면 상태 처리: 빈 결과 · 오래된 자료) ----------
// A category whose GenRank.com rankings came back empty has no page this week; scripts/fetch-data.mjs already kept the
// previous week's file when it had one (data/api-status.json). The result goes to site.health and <body data-health>,
// and assets/states.js renderStaleNotice() tells the visitor. Printed here so the build log shows it too.
const apiStatus = existsSync(new URL('data/api-status.json', root)) ? await readJSON('data/api-status.json') : { categories: {} };
const missingCats = cats.filter((c) => !c.items.length).map((c) => ({ key: c.key, name: c.name, kept: false }));
for (const m of missingCats) console.warn(`[data health] EMPTY ${m.key}: no ranked brands in the snapshot -> page left out of this build`);
cats.splice(0, cats.length, ...cats.filter((c) => c.items.length));
if (!cats.length) { console.error('[data health] every category is empty; nothing built, the deployed pages stay as they were'); process.exit(1); }
const keptCats = Object.entries(apiStatus.categories || {}).filter(([, v]) => v.kept_previous).map(([key, v]) => ({ key, name: cats.find((c) => c.key === key)?.name || key, kept: true, week: v.kept_week }));
for (const k of keptCats) console.warn(`[data health] ${k.key}: GenRank.com answer was empty/failed this week -> showing week ${k.week}`);
const health = { emptyCats: [...keptCats, ...missingCats], apiErrors: Object.entries(apiStatus.categories || {}).filter(([, v]) => v.status !== 'ok').map(([key, v]) => ({ key, status: v.status })) };
console.log(`[data health] ${cats.length} categories with data, ${health.emptyCats.length} empty/kept, api errors ${health.apiErrors.length}`);

for (const c of cats) c.head = headlineFor(c);
const fact = globalFact(cats);
const week = cats[0]?.week;
const ED = editionLabel(week);
const safetyStamp = safetyStampText();
const lastRefresh = refreshLog.entries.at(-1) || null;
const nextRefresh = lastRefresh ? nextMonday(lastRefresh.at) : null;
const ownChild = (it) => childOwn(it);
const recUrl = (it) => ownChild(it)[0]?.url || null;

function safetyStampText() {
  const k = SRC.kats_kr, i = SRC.kats_intl, u = SRC.cpsc;
  const parts = [];
  if (k) parts.push(`국표원 국내 리콜 ${md(k.from)}~${md(k.to)}`);
  if (i) parts.push(`국표원 해외 리콜 ${md(i.from)}~${md(i.to)}`);
  if (u) parts.push(`미국 CPSC ${md(u.checked)} 조회`);
  return parts.join(' · ');
}

// ---------- insights computed from the snapshot (no extra API calls) ----------
const insight = (() => {
  const rows = cats.map((c) => {
    const ci = c.citations;
    const answers = (ci?.answers || []).reduce((a, x) => a + (x.answers || 0), 0);
    const t = Object.fromEntries((ci?.types || []).map((x) => [x.type, x.by_model.reduce((a, b) => a + b.responses, 0)]));
    return { c, answers, pub: t.public ?? 0, shop: t.shopping ?? 0, has: answers > 0 };
  });
  const tot = rows.filter((r) => r.has).reduce((a, r) => ({ answers: a.answers + r.answers, pub: a.pub + r.pub, shop: a.shop + r.shop }), { answers: 0, pub: 0, shop: 0 });
  const recent = (it) => ownChild(it).some((r) => r.date >= RECENT_FROM);
  const allItems = cats.flatMap((c) => c.items.filter((it) => it.agree.of > 0));
  const six = allItems.filter((it) => it.agree.count === it.agree.of);
  const fewer = allItems.filter((it) => it.agree.count < it.agree.of);
  return {
    rows, tot, six: { n: six.length, hit: six.filter(recent).length }, fewer: { n: fewer.length, hit: fewer.filter(recent).length },
    pct: (a, b) => (b ? Math.round((a / b) * 100) : 0),
  };
})();

// Reasons to come back: recalls published in the 90 days before the last recall check, and brands new to a top 10.
const checkedDay = SRC.cpsc?.checked || week;
const since90 = new Date(new Date(`${checkedDay}T00:00:00Z`) - 90 * 864e5).toISOString().slice(0, 10);
const recentRecalls = (() => {
  const seen = new Set();
  const out = [];
  for (const c of cats) for (const it of c.items) {
    for (const r of ownChild(it).filter((x) => x.date >= since90)) {
      const k = `${it.brandKey}|${r.url}`;
      if (seen.has(k)) continue; seen.add(k);
      out.push({ it, c, r });
    }
  }
  return out.sort((a, b) => b.r.date.localeCompare(a.r.date));
})();
const newcomersAll = cats.flatMap((c) => c.items.filter((it) => it.prev == null || it.prev > 10).map((it) => ({ it, c })));
const newcomers = newcomersAll.slice(0, 6);

// ---------- html pieces ----------
function page({ path, title, desc, og, body, depth, jsonld = null, noindex = false }) {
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
<meta property="og:site_name" content="육아템 AI 크로스체크">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}${og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}${og}">
<meta name="theme-color" content="#f3efe4">
<link rel="icon" href="${rel}assets/icon.svg" type="image/svg+xml">
<!-- Pretendard (SIL OFL 1.1), Korean web font for body text; dynamic subset so a phone loads only the glyphs on screen -->
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${rel}assets/style.css">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
</head>
<body data-root="${rel}" data-site="${SITE}" data-week="${esc(week)}" data-edition="${esc(ED)}" data-health="${esc(JSON.stringify({ emptyCats: health.emptyCats }))}">
<a class="skip" href="#main">본문 바로가기</a>
${manifest.mock ? '<div class="mock">개발용 가짜 데이터 화면입니다.</div>' : ''}
<header class="mast">
  <div class="wrap mast-in">
    <a class="logo" href="${rel}./"><span class="logo-mark" aria-hidden="true">✓</span>육아템 AI 크로스체크</a>
    <a class="mast-list" href="${rel}list/">내 후보 <b id="navCount">0</b></a>
  </div>
</header>
<div id="dataState" class="wrap data-state" aria-live="polite" hidden></div>
${body}
<footer class="foot">
  <div class="wrap">
    <p><b>출처: <a href="${GR}/ko-kr" rel="noopener">GenRank.com</a></b> — AI 서비스 6곳에 매주 같은 질문을 하고 답에 나온 브랜드를 세어 만든 지수입니다. 순위는 <b>AI 답변에 자주 나온 순서</b>이지 품질·판매량·안전성 순위가 아닙니다. 이 페이지는 GenRank.com이 운영하거나 특정 브랜드를 보증하는 서비스가 아닙니다.</p>
    <p><b>안전 이력 출처:</b> ${(safety.sources || []).map((s) => `<a href="${esc(s.url)}" rel="noopener">${esc(s.name)}</a> (${esc(s.license)})`).join(' · ')}. 리콜 기록은 그 브랜드의 특정 모델·제조 시기에 대한 공식 조치이며, 지금 파는 다른 제품이 위험하다는 뜻이 아닙니다. 기록이 없다는 것도 안전을 보증하지 않습니다.</p>
    <p class="tiny">GenRank.com ${ED} 주(${md(week)} 시작) · 방법론 ${esc(cats[0]?.method)} · 안전 자료 ${esc(safetyStamp)}${lastRefresh ? ` · 마지막 갱신 ${esc(lastRefresh.at)} · 다음 갱신 ${mdw(nextRefresh)} 06:00 KST` : ''} · <a href="${REPO}/blob/main/data/refresh-log.json" rel="noopener">갱신 기록</a> · 코드 MIT · <a href="${REPO}" rel="noopener">GitHub</a></p>
  </div>
</footer>
<script src="${rel}assets/app.js" type="module"></script>
</body>
</html>
`;
}

// "GenRank.com API 응답" stamp: names the endpoint behind a block, when it was fetched, and links the saved raw
// response (data/raw/, written by src/genrank-api.mjs with request URL + fetched_at).
const rawRec = (path) => { try { return JSON.parse(readFileSync(new URL('../data/raw/' + rawName(path), import.meta.url), 'utf8')); } catch { return null; } };
function apiStamp(rel, paths) {
  const recs = paths.map((p) => [p, rawRec(p)]).filter(([, r]) => r);
  if (!recs.length) return '';
  const at = recs.map(([, r]) => r.fetched_at).sort().at(-1);
  return `<span class="stamp api-stamp">GenRank.com API 응답 ${recs.map(([p]) => `<a href="${rel}${rawHref(p)}"><code>GET ${esc(p)}</code></a>`).join(' ')} · 받은 시각 ${esc(at.slice(0, 16))} KST</span>`;
}
const weekTag = (c, what = '측정') => `<span class="stamp">${what} <a href="${grWeek(c.key, c.week)}" rel="noopener">GenRank.com ${c.ed} 주</a> (${md(c.week)} 시작)</span>`;

function catNav(active, rel) {
  return `<nav class="tabs" aria-label="카테고리">${cats.map((c) =>
    `<a href="${rel}${pathCat(c.key)}"${c.key === active ? ' aria-current="page"' : ''}>${esc(c.short)}</a>`).join('')}</nav>`;
}

function cellRow(it) {
  if (!it.cells.length) return '<p class="muted">AI 서비스별 언급 자료 없음</p>';
  return `<div class="cells" role="img" aria-label="AI 서비스별 4주 언급률">${it.cells.map((x) => {
    const pct = Math.round(x.share * 100);
    const lvl = x.mentions === 0 ? 0 : pct < 10 ? 1 : pct < 20 ? 2 : pct < 35 ? 3 : 4;
    return `<span class="cell l${lvl}" title="${esc(x.name)}: 답변 ${x.trials}개 중 ${x.mentions}개 언급">${x.mentions === 0 ? '–' : pct}</span>`;
  }).join('')}</div>`;
}

function trendHTML(it) {
  const t = it.trend4;
  if (t.length < 2) return '<span class="trend muted">추이 자료 없음</span>';
  return `<span class="trend" title="최근 ${t.length}주 순위">${t.map((p) => `${p.rank}`).join('<i>→</i>')}위</span>`;
}

const dots = (n, of) => `<span class="dots" aria-hidden="true">${'●'.repeat(n)}${'○'.repeat(Math.max(0, of - n))}</span>`;

function recordHTML(r) {
  const src = SRC[r.source]?.short || r.source;
  const what = r.source === 'cpsc' ? r.product || r.title : [r.product, r.model && r.model !== r.product ? r.model : ''].filter(Boolean).join(' · ');
  const extra = r.source === 'cpsc' ? (r.units ? `대상 ${esc(r.units.replace(/^About /, '약 '))}` : '') : [r.brand && `브랜드 ${esc(r.brand)}`, r.firm && `사업자 ${esc(r.firm)}`, r.kind].filter(Boolean).join(' · ');
  return `<li class="rec${r.child ? '' : ' other'}">
    <div class="rec-top"><b>${md(r.date)}</b> <span class="src src-${r.source}">${esc(src)}</span>${r.via === 'company' ? '<span class="tag">같은 회사 다른 브랜드</span>' : ''}${r.same ? '<span class="tag hot">같은 제품명</span>' : ''}${r.child ? '' : '<span class="tag">아이 용품 아님</span>'}</div>
    <div class="rec-what">${esc(what)}</div>
    <div class="rec-meta">${r.hazard?.length ? `위험: ${r.hazard.map(esc).join(', ')}` : ''}${extra ? ` · ${extra}` : ''}</div>
    <a class="rec-link" href="${esc(r.url)}" rel="noopener">${r.source === 'cpsc' ? 'CPSC 공지 원문' : '공공데이터포털 원자료'} ↗</a>
  </li>`;
}

function safetyBlock(it, { open = false, limit = 6 } = {}) {
  const line = safetyLine(it);
  if (!it.brandKey) return `<div class="safe none"><span class="safe-badge">안전 이력 대조 전</span><span>브랜드 사전에 없는 항목이에요.</span></div>`;
  const recs = it.recs.slice(0, limit);
  const body = recs.length ? `<ul class="recs">${recs.map(recordHTML).join('')}</ul>${it.recs.length > limit || it.safety?.more ? `<p class="muted small">그 밖의 기록 ${it.recs.length - limit + (it.safety?.more || 0)}건은 브랜드 페이지와 원자료에서 볼 수 있어요.</p>` : ''}`
    : `<p class="muted small">${esc(it.brandName)} 이름으로 대조했어요 (${esc([...(brandByKey[it.brandKey]?.kr_brand || []).slice(0, 2), ...(brandByKey[it.brandKey]?.en || [])].join(', '))}). 자료 범위: ${esc(safetyStamp)}.</p>`;
  return `<details class="safe ${line.level}"${open ? ' open' : ''}><summary><span class="safe-badge">${esc(line.badge)}</span><span>${line.text}</span></summary>${body}</details>`;
}

/** The four next steps every result ends with. Plain links, so they work without JavaScript. */
function actions(it, c, rel, { big = false } = {}) {
  const url = recUrl(it);
  return `<nav class="acts${big ? ' big' : ''}" aria-label="${esc(it.name)} 다음 행동">
    <a class="act act-gr" href="${grEnt(it.slug)}" rel="noopener">GenRank에서 AI 답변 보기 ↗</a>
    ${url ? `<a class="act act-rec" href="${esc(url)}" rel="noopener">리콜 원문 보기 ↗</a>` : `<a class="act act-rec" href="${rel}${pathBrand(it.slug)}#safety">대조한 리콜 자료 보기</a>`}
    <a class="act act-pick pick" role="button" aria-pressed="false" href="${rel}list/?add=${encodeURIComponent(it.slug)}" data-id="${esc(it.id)}" data-slug="${esc(it.slug)}" data-name="${esc(it.name)}" data-cat="${esc(c.key)}" data-rank="${it.rank}" data-week="${esc(c.week)}">＋ 후보에 담기</a>
    <a class="act act-share" href="${SITE}${pathBrand(it.slug)}" data-share data-title="${esc(`${it.name} — AI ${it.agree.count}/${it.agree.of}곳 추천 · ${safetyLine(it).badge}`)}">공유</a>
  </nav>`;
}

/** The verdict slip: the answer to "is the thing I'm about to buy OK?". Mirrored in assets/app.js for search results. */
function slip(it, c, rel, label = '점검 결과') {
  const line = safetyLine(it);
  return `<article class="slip" data-block="slip-${esc(it.slug)}">
  <header class="slip-h"><span>${esc(label)} · ${esc(c.short)}</span><a class="mono" href="${grWeek(c.key, c.week)}" rel="noopener">GenRank.com ${c.ed} 주</a></header>
  <h3 class="slip-name"><a href="${rel}${pathBrand(it.slug)}">${esc(it.name)}</a></h3>
  <dl class="slip-rows">
    <div><dt>AI 추천</dt><dd><b>${it.agree.count}/${it.agree.of}곳</b> ${dots(it.agree.count, it.agree.of)} <span class="muted">${esc(c.short)} ${it.rank}위</span></dd></div>
    <div><dt>리콜 기록</dt><dd><span class="verdict v-${line.level}">${esc(line.badge)}</span></dd></div>
  </dl>
  <p class="slip-text">${line.text}</p>
  ${actions(it, c, rel)}
</article><!--/db-->`;
}

function itemHTML(it, c, rel) {
  return `<li class="item${it.all ? ' all' : ''}${it.few ? ' few' : ''}" id="e-${esc(it.slug)}" data-block="item-${esc(it.slug)}">
  <div class="it-head">
    <span class="rk">${it.rank}</span>
    <div class="it-name">
      <a class="nm" href="${rel}${pathBrand(it.slug)}">${esc(it.name)}</a>
      <div class="it-sub"><span class="agree${it.few ? ' low' : ''}" title="AI ${it.agree.of}곳 중 ${it.agree.count}곳이 4주 동안 한 번 이상 언급">AI ${it.agree.count}/${it.agree.of}</span><span class="mv ${it.move.kind}">${it.move.kind === 'same' ? '순위 유지' : it.move.kind === 'new' ? '새로 진입' : it.move.label}</span>${trendHTML(it)}${it.split ? '<span class="flag">AI마다 의견 갈림</span>' : ''}</div>
    </div>
  </div>
  ${cellRow(it)}
  ${safetyBlock(it)}
  ${actions(it, c, rel)}
</li><!--/db-->`;
}

function firstCheck(c) {
  const h = c.head;
  const allNames = c.sum.all.slice(0, 3).map((r) => r.name);
  const few = c.items.filter((x) => x.few).sort((a, b) => a.agree.count - b.agree.count).slice(0, 2);
  const rec = c.items.filter((x) => x.safety?.child).length;
  return `<section class="check" aria-labelledby="chk-${c.key}" data-block="check-${c.key}">
  <h2 id="chk-${c.key}">구매 전 점검표 <small>${esc(c.name)}</small></h2>
  <p class="check-lead">${h.html}</p>
  <ol class="check-list">
    <li><b>리콜 기록부터</b> 상위 10개 중 <b>${rec}개</b> 브랜드에 아이 관련 리콜 기록이 있어요.${h.target ? ` <a href="#e-${esc(h.target.slug)}">${esc(h.target.name)} 기록 보기</a>` : ''}</li>
    <li><b>AI 6곳이 다 말한 곳</b> ${c.sum.all.length ? `${c.sum.all.length}개${allNames.length ? ` — ${allNames.map(esc).join(', ')}${c.sum.all.length > 3 ? ' 등' : ''}` : ''}` : '이번 주엔 없어요. 답이 많이 갈리는 카테고리예요.'}</li>
    <li><b>한 번 더 볼 곳</b> ${few.length ? few.map((x) => `<a href="#e-${esc(x.slug)}">${esc(x.name)}</a>(AI ${x.agree.count}/${x.agree.of})`).join(', ') + ' — 일부 AI만 말했어요.' : `상위 10개 모두 AI ${fewMax(c.surfaces.length) + 1}곳 이상이 말했어요.`}</li>
  </ol>
  <p class="stamps">${weekTag(c)} <a class="stamp" href="${grCat(c.key)}" rel="noopener">GenRank.com 원본 순위 ↗</a> <span class="stamp">안전 자료 ${esc(safetyStamp)}</span></p>
</section><!--/db-->`;
}

function questionsHTML(c) {
  if (!c.questions.length) return '';
  return `<section class="block" aria-labelledby="q-${c.key}" data-block="questions-${c.key}">
  <h2 id="q-${c.key}">AI에게 이렇게 물었어요 <small>질문 ${c.questions.length}개</small></h2>
  <p class="sub">GenRank.com이 매주 AI 6곳에 똑같이 묻는 질문이에요. 누르면 GenRank.com에서 AI별 답변과 순위를 볼 수 있어요.</p>
  <ul class="qs">${c.questions.map((q) => `<li><a href="${grQ(q.slug)}" rel="noopener">${esc(q.text)} ↗</a></li>`).join('')}</ul>
  <p class="stamps">${apiStamp('../../', [`/categories/${c.key}/questions`])} ${weekTag(c, '질문 목록')}</p>
</section><!--/db-->`;
}

function sourcesHTML(c) {
  const ci = c.citations;
  if (!ci?.types?.length) return '';
  const TYPE_KO = { portal: '포털', social: 'SNS', community: '커뮤니티', directory: '리뷰·플레이스', shopping: '쇼핑몰', media: '언론', reference: '백과·자료', public: '공공기관', other: '기타' };
  const sh = typeShares(ci).filter((t) => t.share > 0);
  const row = insight.rows.find((r) => r.c.key === c.key);
  return `<section class="block" aria-labelledby="src-${c.key}" data-block="sources-${c.key}">
  <h2 id="src-${c.key}">AI는 무엇을 보고 답했나</h2>
  <p class="sub">이번 주 AI 답변 ${row.answers}개 중 <b>공공기관 자료를 인용한 답은 ${row.pub}개</b>, 쇼핑몰을 인용한 답은 ${row.shop}개였어요. 리콜·인증 같은 안전 정보가 AI 답에 잘 안 나오는 이유라, 위의 안전 이력을 따로 붙였어요.</p>
  <div class="bar">${sh.map((t) => `<span class="t-${t.type}" style="width:${(t.share * 100).toFixed(1)}%"></span>`).join('')}</div>
  <ul class="bar-legend">${sh.map((t) => `<li><i class="t-${t.type}"></i>${TYPE_KO[t.type] || t.type} ${Math.round(t.share * 100)}%</li>`).join('')}</ul>
  <ul class="domains">${(ci.domains || []).slice(0, 5).map((d) => `<li><span>${esc(d.domain)}</span><span>답변 ${d.responses}건 · AI ${d.models}곳</span></li>`).join('')}</ul>
  <p class="stamps">${apiStamp('../../', [`/categories/${c.key}/citations`])} ${weekTag(c, '인용 출처')} <a class="stamp" href="${GR_SOURCES}" rel="noopener">GenRank.com 출처 순위 ↗</a></p>
</section><!--/db-->`;
}

function updatedLine() {
  if (!lastRefresh) return '';
  return `<p class="upd"><span>마지막 갱신 <b>${esc(lastRefresh.at)}</b></span><span>다음 갱신 <b>${mdw(nextRefresh)} 06:00</b> 예정</span><a href="${REPO}/blob/main/data/refresh-log.json" rel="noopener">갱신 기록 보기</a></p>`;
}

// ---------- pages ----------
const outFiles = [];
async function emit(path, html) {
  const file = new URL(path.endsWith('/') || path === '' ? `${path}index.html` : path, root);
  await mkdir(new URL('./', file), { recursive: true });
  await writeFile(file, html);
  outFiles.push(path);
}
for (const dir of ['c', 'b', 'list']) await rm(new URL(`${dir}/`, root), { recursive: true, force: true });

const og = { site: SITE, pages: [] };

// The example slip on the home page: the most AI-agreed brand with a same-product-name recall, else the first headline target.
const featured = (() => {
  const cand = cats.flatMap((c) => c.items.map((it) => ({ it, c }))).filter(({ it }) => ownChild(it).some((r) => r.date >= RECENT_FROM));
  cand.sort((a, b) => Number(ownChild(b.it).some((r) => r.same)) - Number(ownChild(a.it).some((r) => r.same))
    || b.it.agree.count - a.it.agree.count || (ownChild(b.it)[0]?.date || '').localeCompare(ownChild(a.it)[0]?.date || ''));
  return cand[0] || null;
})();
// Quick picks: each category's headline brand (what parents ask about most often in this data).
const quick = [...new Map(cats.filter((c) => c.head.target).map((c) => [c.head.target.slug, { it: c.head.target, c }])).values()].slice(0, 6);

// Home
{
  const rel = '';
  const pctSix = insight.pct(insight.six.hit, insight.six.n), pctFewer = insight.pct(insight.fewer.hit, insight.fewer.n);
  const body = `<main id="main" class="wrap home">
  <section class="lead" data-block="headline">
    <p class="kicker"><span class="chip-ed">GenRank.com ${ED} 주</span> 육아용품 8개 카테고리 × 공식 리콜 자료 3종</p>
    <h1>AI가 모두 추천한 육아템,<br>리콜 이력까지 같이 보는 곳</h1>
    <p class="lead-num">${fact.html.replace(' AI 답에는 이런 기록이 거의 나오지 않아요.', '')} <a href="${GR_PARENT}" rel="noopener">GenRank.com 베이비 및 키즈 순위 ↗</a></p>
  </section><!--/db-->
  <form class="finder" id="finder" action="./" method="get" role="search" aria-label="사려는 육아템 점검">
    <label for="q" class="finder-label">지금 사려는 것을 넣어 보세요</label>
    <div class="finder-row">
      <input id="q" name="q" type="search" placeholder="브랜드나 품목 (예: 베이비브레짜, 카시트)" autocomplete="off" enterkeyhint="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="suggest">
      <button type="submit">점검</button>
    </div>
    <ul id="suggest" class="suggest" role="listbox" hidden></ul>
    <p class="finder-try"><span>바로 눌러 보기</span>${quick.map(({ it }) => `<a class="try" href="${pathBrand(it.slug)}" data-q="${esc(it.name)}">${esc(it.name)}</a>`).join('')}</p>
    <noscript><p class="muted small">자바스크립트가 꺼져 있으면 위 이름이나 아래 카테고리 점검표를 눌러 주세요.</p></noscript>
  </form>
  <div id="verdict" class="verdict-slot" aria-live="polite">
    ${featured ? slip(featured.it, featured.c, rel, '이번 주 먼저 볼 결과') : ''}
  </div>

  <section class="receipt" id="receipt" aria-labelledby="rc-h">
    <div class="receipt-h"><h2 id="rc-h">카테고리별 점검표</h2><span class="mono">${ED} 주 · 상위 10개씩</span></div>
    <ol class="rc-list">${cats.map((c) => {
      const n = c.items.filter((x) => x.safety?.child).length;
      return `<li class="rc" data-block="cat-${c.key}">
      <a class="rc-main" href="${pathCat(c.key)}"><span class="rc-name">${esc(c.short)}</span><span class="rc-count"><b>${n}</b>/${c.items.length} 리콜 기록</span></a>
      <p class="rc-head">${c.head.html}</p>
      <p class="rc-links"><a href="${pathCat(c.key)}">점검표 열기 →</a><a href="${grCat(c.key)}" rel="noopener">GenRank.com 순위 ↗</a><a href="${grWeek(c.key, c.week)}" rel="noopener">${c.ed} 주 에디션 ↗</a></p>
    </li><!--/db-->`;
    }).join('')}${missingCats.map((m) => `<li class="rc state state-empty" data-state="empty" data-block="cat-${m.key}"><span class="rc-name">${esc(SHORT_CAT[m.key] || m.name)}</span><p class="rc-head">이번 주 GenRank.com 측정 자료가 비어 있어 점검표를 잠시 뺐어요.</p><p class="rc-links"><a href="${grCat(m.key)}" rel="noopener">GenRank.com 순위 ↗</a></p></li><!--/db-->`).join('')}</ol>
  </section>

  <section class="block back" aria-labelledby="back-h">
    <h2 id="back-h">다음 주에 다시 볼 이유</h2>
    <p class="sub">AI 추천은 매주 바뀌고, 리콜은 수시로 나와요. 매주 월요일 아침 두 자료를 다시 맞춰 봐요.</p>
    ${updatedLine()}
    <h3>최근 90일 안에 나온 리콜 기록 <small>${md(since90)} 이후 · ${recentRecalls.length}건</small></h3>
    ${recentRecalls.length ? `<ul class="news">${recentRecalls.map(({ it, c, r }) => `<li data-block="recent-${esc(it.slug)}-${esc(r.date)}"><b class="mono">${md(r.date)}</b> <a href="${pathBrand(it.slug)}">${esc(it.name)}</a> <span class="muted">${esc(c.short)} · AI ${it.agree.count}/${it.agree.of}</span><br><span class="news-what">${esc(SRC[r.source]?.short || r.source)} 「${esc((r.product || r.title || '').slice(0, 70))}」${r.hazard?.length ? ` · ${esc(r.hazard.join('·'))} 위험` : ''}</span> <a href="${esc(r.url)}" rel="noopener">원문 ↗</a> <a href="${grEnt(it.slug)}" rel="noopener">GenRank.com ↗</a></li><!--/db-->`).join('')}</ul>` : '<p class="muted small">이 기간에 상위 브랜드와 이름이 맞는 새 리콜은 없었어요.</p>'}
    <h3>이번 주 상위 10에 새로 든 곳 <small>${newcomersAll.length}개${newcomersAll.length > newcomers.length ? ` 중 ${newcomers.length}개` : ''}</small></h3>
    ${newcomers.length ? `<ul class="news">${newcomers.map(({ it, c }) => `<li data-block="new-${esc(it.slug)}"><a href="${pathBrand(it.slug)}">${esc(it.name)}</a> <span class="muted">${esc(c.short)} ${it.rank}위${it.prev ? ` (지난주 ${it.prev}위)` : ' (지난주 순위 없음)'}</span> · <span class="verdict v-${safetyLine(it).level} sm">${esc(safetyLine(it).badge)}</span> <a href="${grEnt(it.slug)}" rel="noopener">GenRank.com ↗</a></li><!--/db-->`).join('')}</ul>` : '<p class="muted small">이번 주엔 없어요.</p>'}
    <p class="back-cta"><a class="btn" href="list/">내 후보 보기</a><span>후보에 담아 두면 다음 주에 순위 변화와 저장 뒤 새 리콜을 표시해요.</span></p>
  </section>

  <section class="block insight" aria-labelledby="ins-h" data-block="insight">
    <h2 id="ins-h">이 서비스에서만 보이는 것</h2>
    <p class="ins-big">이번 주 AI 답변 ${insight.tot.answers}개(${insight.rows.filter((r) => r.has).length}개 카테고리) 중 <b>공공기관 자료를 인용한 답은 ${insight.tot.pub}개(${insight.pct(insight.tot.pub, insight.tot.answers)}%)</b>뿐이고, 쇼핑몰을 인용한 답은 ${insight.tot.shop}개(${insight.pct(insight.tot.shop, insight.tot.answers)}%)였어요.</p>
    <table class="ins-t">
      <caption>카테고리별, 이번 주 AI 답변 중 그 출처를 인용한 답의 수 (GenRank.com ${ED} 주)</caption>
      <thead><tr><th scope="col">카테고리</th><th scope="col">공공기관</th><th scope="col">쇼핑몰</th><th scope="col">근거</th></tr></thead>
      <tbody>${insight.rows.map((r) => `<tr><th scope="row">${esc(r.c.short)}</th>${r.has ? `<td><b>${r.pub}</b>/${r.answers}</td><td>${r.shop}/${r.answers}</td>` : '<td colspan="2" class="muted">이번 주 출처 자료 없음</td>'}<td><a href="${grWeek(r.c.key, r.c.week)}" rel="noopener">GenRank ↗</a></td></tr>`).join('')}</tbody>
    </table>
    <p class="ins-2"><b>AI가 입을 모았다고 리콜 이력이 적은 건 아니었어요.</b> AI 6곳이 모두 추천한 항목 ${insight.six.n}개 중 ${insight.six.hit}개(${pctSix}%), 5곳 이하가 추천한 항목 ${insight.fewer.n}개 중 ${insight.fewer.hit}개(${pctFewer}%)가 2017년 이후 아이 관련 리콜 기록이 있는 브랜드였어요.</p>
    <p class="stamps">${apiStamp('', ['/runs', '/models'])} <span class="stamp">AI 답변·인용: GenRank.com API <code>/categories/{key}/citations</code>, <code>/matrix</code> (${ED} 주)</span> <a class="stamp" href="${GR_SOURCES}" rel="noopener">GenRank.com 출처 순위 ↗</a> <span class="stamp">리콜: ${esc(safetyStamp)}</span></p>
  </section><!--/db-->

  <section class="block how">
    <h2>이렇게 맞춰 봐요</h2>
    <ol>
      <li><b>AI 추천</b>: <a href="https://www.genrank.com/data/api" rel="noopener">GenRank.com API</a>에서 카테고리별 상위 10개, AI 서비스 6곳의 4주 언급 수, 8주 순위, 질문, 인용 출처를 매주 받아요(요청 코드 <a href="${REPO}/blob/main/src/genrank-api.mjs" rel="noopener"><code>src/genrank-api.mjs</code></a>, 받은 응답 원본 <a href="${REPO}/tree/main/data/raw" rel="noopener"><code>data/raw/</code></a>). API 키는 서버에서만 쓰고 이 페이지에는 없어요.</li>
      <li><b>안전 이력</b>: 브랜드 이름을 국표원 국내·해외 리콜 공개 파일과 미국 CPSC 리콜 API에 대조해요. 이름이 정확히 맞는 기록만, 날짜와 원문 링크를 붙여 보여 줘요.</li>
      <li><b>한계</b>: 국표원 공개 파일은 ${md(SRC.kats_kr?.from || '')}~${md(SRC.kats_kr?.to || '')} 기록이라 그 뒤 국내 리콜은 <a href="https://www.consumer.go.kr/user/ftc/consumer/recallInfo/621/selectRecallInfoInternalList.do" rel="noopener">소비자24 리콜정보</a>에서 확인하세요.</li>
    </ol>
  </section>
</main>`;
  og.pages.push({ file: 'og/home.png', kicker: `AI 추천 × 공식 리콜 기록 · GenRank.com ${ED} 주`, title: 'AI가 모두 추천한 육아템, 리콜 이력까지 같이 보는 곳', line: fact.plain.replace(' AI 답에는 이런 기록이 거의 나오지 않아요.', ''), foot: `출처: GenRank.com (${md(week)} 주) · 국표원 · 미국 CPSC` });
  await emit('', page({
    path: '', depth: 0, og: 'og/home.png',
    title: 'AI가 모두 추천한 육아템, 리콜 이력까지 | 육아템 AI 크로스체크',
    desc: `${fact.plain.replace(' AI 답에는 이런 기록이 거의 나오지 않아요.', '')} 사려는 브랜드를 넣으면 AI 추천 수와 리콜 기록을 바로 보여 줘요. 출처: GenRank.com, 국가기술표준원, 미국 CPSC.`,
    jsonld: [
      { '@context': 'https://schema.org', '@type': 'WebSite', name: '육아템 AI 크로스체크', url: SITE, inLanguage: 'ko' },
      {
        '@context': 'https://schema.org', '@type': 'Dataset', name: `AI 추천 육아용품 × 공식 리콜 기록 (GenRank.com ${ED} 주)`,
        description: `GenRank.com이 AI 서비스 6곳에서 측정한 육아용품 8개 카테고리 상위 10개 브랜드를 국가기술표준원 리콜 공개 파일과 미국 CPSC 리콜 API에 대조한 결과. ${fact.plain}`,
        url: SITE, inLanguage: 'ko', dateModified: week, temporalCoverage: `${cats[0]?.histWeeks?.at(-1) || week}/${week}`,
        isBasedOn: [GR, SRC.kats_kr?.url, SRC.kats_intl?.url, SRC.cpsc?.url].filter(Boolean),
        creator: { '@type': 'Person', name: '김철민' }, license: 'https://opensource.org/licenses/MIT',
        distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE}data/site.json` }],
      },
    ],
    body,
  }));
}

// Category pages
for (const c of cats) {
  const rel = '../../';
  const body = `<main id="main" class="wrap">
  ${catNav(c.key, rel)}
  <div class="cat-top" data-block="cattop-${c.key}">
    <h1>${esc(c.name)} <small>AI 추천 상위 10 × 리콜 기록</small></h1>
    <p class="cat-links"><a href="${grCat(c.key)}" rel="noopener">GenRank.com 원본 순위 ↗</a><a href="${grWeek(c.key, c.week)}" rel="noopener">${c.ed} 주 에디션 ↗</a></p>
  </div><!--/db-->
  ${firstCheck(c)}
  <section class="block" aria-labelledby="rk-${c.key}">
    <div class="block-h"><h2 id="rk-${c.key}">AI가 자주 말한 순서</h2><button class="ghost" type="button" data-toggle="help-${c.key}" aria-expanded="false">읽는 법</button></div>
    <div class="help" id="help-${c.key}" hidden>
      <p><b>AI n/6</b>: 최근 4주(${md(c.window?.from_week || '')}~${md(c.window?.to_week || '')} 주) 동안 그 브랜드를 한 번이라도 말한 AI 수. <b>숫자 칸</b>: AI마다 답변 중 그 브랜드를 말한 비율(%), 진할수록 자주. <b>4주 순위</b>: 왼쪽이 오래된 주.</p>
      <p>순위는 AI 답변에 자주 나온 순서이고, 품질·판매량·안전성 순위가 아니에요. 안전 이력은 이름이 같은 브랜드의 공식 리콜 기록이에요.</p>
    </div>
    <div class="legend" aria-hidden="true"><span>칸 순서</span>${c.surfaces.map((s, i) => `<span>${i + 1} ${esc(s.name.replace('Gemini 3.5 Flash-Lite', 'Gemini').replace('Google AI Overviews', '구글 AI 개요').replace('Naver AI Briefing', '네이버 AI 브리핑').replace('Naver AI Tab', '네이버 AI탭').replace('Claude Haiku 5.5', 'Claude').replace('GPT-6 Luna', 'ChatGPT'))}</span>`).join('')}</div>
    <ol class="items">${c.items.map((it) => itemHTML(it, c, rel)).join('')}</ol>
    <p class="stamps">${apiStamp(rel, [`/categories/${c.key}/rankings`, `/categories/${c.key}/matrix`, `/categories/${c.key}/history`])} ${weekTag(c, '순위')} <span class="stamp">AI별 언급 ${md(c.window?.from_week || '')}~${md(c.window?.to_week || '')} 4주 합계</span> <span class="stamp">안전 자료 ${esc(safetyStamp)}</span></p>
  </section>
  ${questionsHTML(c)}
  ${sourcesHTML(c)}
  <section class="block" id="mylist">
    <div class="block-h"><h2>내 후보</h2><a class="ghost" href="${rel}list/">후보 모아 보기 →</a></div>
    <p class="sub">＋ 후보에 담기를 누르면 이 기기에 저장돼요. 후보 페이지에서 링크로 공유하고, 다음 주(${mdw(nextRefresh || week)} 갱신)에 다시 열면 순위 변화와 새 리콜 기록을 알려 드려요.</p>
  </section>
</main>`;
  const desc = `${c.head.plain} ${c.name} AI 추천 상위 10개를 국표원·미국 CPSC 리콜 자료와 대조. GenRank.com ${c.ed} 주.`;
  og.pages.push({ file: `og/c-${c.key}.png`, kicker: `${c.name} · AI 추천 × 리콜 기록`, title: c.head.ogTitle, line: c.head.ogLine, foot: `출처: GenRank.com (${md(c.week)} 주) · 국가기술표준원 · 미국 CPSC` });
  await emit(pathCat(c.key), page({
    path: pathCat(c.key), depth: 2, og: `og/c-${c.key}.png`,
    title: `${c.name} AI 추천 브랜드 리콜 기록 대조 (${c.ed} 주) | 육아템 AI 크로스체크`, desc,
    jsonld: [
      {
        '@context': 'https://schema.org', '@type': 'ItemList', name: `${c.name} — AI가 자주 추천한 브랜드 (GenRank.com ${c.ed} 주)`,
        itemListOrder: 'https://schema.org/ItemListOrderAscending', numberOfItems: c.items.length,
        itemListElement: c.items.map((it) => ({ '@type': 'ListItem', position: it.rank, name: it.name, url: SITE + pathBrand(it.slug) })),
      },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '홈', item: SITE }, { '@type': 'ListItem', position: 2, name: c.name, item: SITE + pathCat(c.key) }] },
    ],
    body,
  }));
}

// Brand pages
const brandPages = [];
for (const c of cats) {
  for (const it of c.items) {
    if (brandPages.includes(pathBrand(it.slug))) continue;
    const rel = '../../';
    const line = safetyLine(it);
    const hist = it.series.length ? `<table class="hist"><caption>주별 순위 (GenRank.com, 주 시작일)</caption><tr>${it.series.map((p) => `<th>${md(p.week_start).slice(5)}</th>`).join('')}</tr><tr>${it.series.map((p) => `<td>${p.rank}</td>`).join('')}</tr></table>` : '<p class="muted">순위 추이 자료 없음</p>';
    const body = `<main id="main" class="wrap">
  <p class="crumb"><a href="${rel}">홈</a> › <a href="${rel}${pathCat(c.key)}">${esc(c.name)}</a></p>
  ${slip(it, c, rel, '점검 결과').replace('<h3 class="slip-name">', '<h1 class="slip-name">').replace(/<\/a><\/h3>/, '</a></h1>')}
  <section class="block" data-block="cells-${esc(it.slug)}"><h2>AI 서비스별 언급 (4주)</h2>${cellRow(it)}<div class="legend" aria-hidden="true"><span>칸 순서</span>${c.surfaces.map((s, i) => `<span>${i + 1} ${esc(s.name)}</span>`).join('')}</div>
    <p class="stamps">${apiStamp(rel, [`/categories/${c.key}/matrix`])} <span class="stamp">집계 ${md(c.window?.from_week || '')}~${md(c.window?.to_week || '')} · <a href="${grEnt(it.slug)}" rel="noopener">GenRank.com 브랜드 페이지</a></span></p></section><!--/db-->
  <section class="block" data-block="hist-${esc(it.slug)}"><h2>순위 추이</h2>${hist}<p class="stamps">${apiStamp(rel, [`/categories/${c.key}/history`])} ${weekTag(c, '최근')} <a class="stamp" href="${grCat(c.key)}" rel="noopener">GenRank.com 카테고리 순위 ↗</a></p></section><!--/db-->
  <section class="block" id="safety" data-block="safety-${esc(it.slug)}"><h2>안전 이력</h2>${safetyBlock(it, { open: true, limit: 12 })}<p class="stamps"><span class="stamp">안전 자료 ${esc(safetyStamp)}</span> <a class="stamp" href="${grEnt(it.slug)}" rel="noopener">AI 언급: GenRank.com ↗</a></p></section><!--/db-->
</main>`;
    const desc = `${it.name}: ${c.name} AI 추천 ${it.rank}위(GenRank.com ${c.ed} 주), AI 6곳 중 ${it.agree.count}곳 언급. ${line.plain}`;
    og.pages.push({ file: `og/b-${it.id.slice(0, 8)}.png`, kicker: `${c.name} · ${it.rank}위 · AI ${it.agree.count}/${it.agree.of}`, title: it.name, line: line.plain, foot: `출처: GenRank.com (${md(c.week)} 주) · 국가기술표준원 · 미국 CPSC` });
    const p = pathBrand(it.slug);
    await emit(`b/${it.slug}/`, page({
      path: p, depth: 2, og: `og/b-${it.id.slice(0, 8)}.png`, title: `${it.name} — AI 추천 ${it.agree.count}/6곳 · 리콜 기록 대조 | 육아템 AI 크로스체크`, desc,
      jsonld: [
        { '@context': 'https://schema.org', '@type': 'WebPage', name: `${it.name} AI 추천·리콜 기록`, url: SITE + p, inLanguage: 'ko', dateModified: c.week, about: { '@type': 'Brand', name: it.brandName || it.name }, isBasedOn: [grEnt(it.slug)] },
        { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '홈', item: SITE }, { '@type': 'ListItem', position: 2, name: c.name, item: SITE + pathCat(c.key) }, { '@type': 'ListItem', position: 3, name: it.name, item: SITE + p }] },
      ],
      body,
    }));
    brandPages.push(p);
  }
}

// Candidate list page (dynamic: reads data/site.json; works from a shared ?p= link and from ?add= links)
await emit('list/', page({
  path: 'list/', depth: 1, og: 'og/home.png', noindex: true,
  title: '내 후보 리스트 | 육아템 AI 크로스체크', desc: '저장한 육아템 후보의 AI 추천 순위 변화와 리콜 기록을 한 번에 봐요. 링크로 공유할 수 있어요.',
  body: `<main id="main" class="wrap">
  <h1 class="b-title">내 후보 리스트</h1>
  <p class="b-lead" id="listLead">점검 결과의 ＋ 후보에 담기를 누르면 여기에 모여요.</p>
  ${updatedLine()}
  <div id="listStatus" class="status" aria-live="polite"><div class="skel"></div><div class="skel"></div></div>
  <ol id="listItems" class="items compact"></ol>
  <div class="share" id="shareBox" hidden>
    <button class="primary" type="button" id="shareBtn">후보 링크 복사</button>
    <p class="muted small" id="shareMsg">링크를 받은 사람도 같은 후보와 리콜 기록을 볼 수 있어요.</p>
  </div>
  <p class="stamps"><span class="stamp">측정 <a href="${GR}/ko-kr" rel="noopener">GenRank.com</a> ${ED} 주</span> <span class="stamp">안전 자료 ${esc(safetyStamp)}</span></p>
</main>`,
}));

// data/site.json for the home search, the list page and the client
const aliasOf = (it) => {
  const b = brandByKey[it.brandKey] || {};
  return [...new Set([it.brandName, ...(b.kr_brand || []), ...(b.en || [])].filter(Boolean))];
};
const site = {
  week, edition: ED, generated: manifest.generated_at, health, mock: !!manifest.mock, safetyStamp, site: SITE,
  refreshed: lastRefresh?.at || null, next: nextRefresh,
  cats: cats.map((c) => ({ key: c.key, name: c.name, short: c.short, week: c.week, ed: c.ed, words: CAT_WORDS[c.key] || [], page: pathCat(c.key), gr: grCat(c.key), grWeek: grWeek(c.key, c.week), head: c.head.plain, recalls: c.items.filter((x) => x.safety?.child).length, n: c.items.length, top: c.items.filter((x) => ownChild(x).length).slice(0, 3).map((x) => x.slug) })),
  items: Object.fromEntries(cats.flatMap((c) => c.items.map((it) => [it.slug, {
    id: it.id, name: it.name, cat: c.key, catName: c.name, catShort: c.short, rank: it.rank, agree: it.agree.count, of: it.agree.of,
    safety: safetyLine(it), latest: it.recs.find((r) => r.child && r.via === 'brand')?.date || null, rec: recUrl(it),
    gr: grEnt(it.slug), grWeek: grWeek(c.key, c.week), ed: c.ed, page: pathBrand(it.slug), alias: aliasOf(it),
  }]))),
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
await writeFile(new URL('robots.txt', root), `User-agent: *\nAllow: /\nDisallow: /list/\n\nSitemap: ${SITE}sitemap.xml\n`);
await writeFile(new URL('.nojekyll', root), '');
console.log(`built ${outFiles.length} files: home, ${cats.length} categories, ${brandPages.length} brand pages, list; sitemap ${urls.length} urls`);
