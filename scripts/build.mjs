// Prerenders the site from the weekly snapshot: every number and brand is in the first HTML.
//   node scripts/build.mjs
// Inputs : data/manifest.json, data/categories/*.json (GenRank.com API v2), data/safety/safety.json (recall join)
// Outputs: index.html, c/{key}/index.html, b/{slug}/index.html, list/index.html, data/site.json,
//          data/og.json (text for scripts/make-og.py), sitemap.xml, robots.txt
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { agreement, shareCells, moveOf, rankSeries, typeShares, spread, summarize, isFew, isAll, fewMax } from '../assets/calc.js';
import { sameLine } from './safety-match.mjs';
import { headlineFor, safetyLine, globalFact } from './headline.mjs';

const root = new URL('../', import.meta.url);
const SITE = 'https://chriskcm.github.io/ai-crosscheck-baby/';
const GR = 'https://www.genrank.com';
const readJSON = async (p) => JSON.parse(await readFile(new URL(p, root), 'utf8'));
const manifest = await readJSON('data/manifest.json');
const safety = existsSync(new URL('data/safety/safety.json', root)) ? await readJSON('data/safety/safety.json') : { brands: {}, entityBrand: {}, sources: [] };
const { brands: brandDict } = await readJSON('data/safety/brands.json');
const brandByKey = Object.fromEntries(brandDict.map((b) => [b.key, b]));
const SRC = Object.fromEntries((safety.sources || []).map((s) => [s.id, s]));

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const grCat = (key) => `${GR}/ko-kr/c/${encodeURIComponent(key)}`;
const grEnt = (slug) => `${GR}/ko-kr/e/${encodeURIComponent(slug)}`;
const pathCat = (key) => `c/${key}/`;
const pathBrand = (slug) => `b/${encodeURIComponent(slug)}/`;
const md = (iso) => { const [y, m, d] = String(iso).split('-'); return `${y}.${Number(m)}.${Number(d)}`; };
const SHORT_CAT = {
  'products-baby-nursery': '아기침대·가구', 'products-baby-safety': '베이비 모니터', 'products-baby-clothing': '유아동 의류',
  'products-baby-care': '스킨케어·목욕', 'products-baby-strollers': '유모차·카시트', 'products-baby-feeding': '수유·이유',
  'products-baby-diapering': '기저귀·물티슈', 'products-baby-toys': '장난감',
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
  const sum = summarize(rows, mrow);
  cats.push({
    key: c.key, name: c.name, short: SHORT_CAT[c.key] || c.name, week: d.rankings.week_start, prevWeek: d.rankings.previous_week,
    method: d.rankings.methodology_version, window: d.matrix?.window, total: d.detail?.category?.brands ?? c.brands,
    surfaces, items, sum, citations: d.citations, histWeeks: (d.history?.weeks || []).map((w) => w.week_start),
  });
}
for (const c of cats) c.head = headlineFor(c);
const fact = globalFact(cats);
const week = cats[0]?.week;
const safetyStamp = safetyStampText();

function safetyStampText() {
  const k = SRC.kats_kr, i = SRC.kats_intl, u = SRC.cpsc;
  const parts = [];
  if (k) parts.push(`국표원 국내 리콜 ${md(k.from)}~${md(k.to)}`);
  if (i) parts.push(`국표원 해외 리콜 ${md(i.from)}~${md(i.to)}`);
  if (u) parts.push(`미국 CPSC ${md(u.checked)} 조회`);
  return parts.join(' · ');
}

// ---------- html pieces ----------
function page({ path, title, desc, og, body, depth, jsonld = null, noindex = false, extraHead = '' }) {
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
<meta name="theme-color" content="#f6f1e7">
<link rel="icon" href="${rel}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${rel}assets/style.css">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
${extraHead}
</head>
<body data-root="${rel}">
<a class="skip" href="#main">본문 바로가기</a>
${manifest.mock ? '<div class="mock">개발용 가짜 데이터 화면입니다.</div>' : ''}
<header class="mast">
  <div class="wrap mast-in">
    <a class="logo" href="${rel}./"><span class="logo-mark" aria-hidden="true">✓</span>육아템 AI 크로스체크</a>
    <a class="mast-list" href="${rel}list/">내 후보 <b id="navCount">0</b></a>
  </div>
</header>
${body}
<footer class="foot">
  <div class="wrap">
    <p><b>출처: GenRank.com</b> — AI 서비스 6곳에 매주 같은 질문을 하고 답에 나온 브랜드를 세어 만든 지수입니다. 순위는 <b>AI 답변에 자주 나온 순서</b>이지 품질·판매량·안전성 순위가 아닙니다. 이 페이지는 GenRank.com이 운영하거나 특정 브랜드를 보증하는 서비스가 아닙니다.</p>
    <p><b>안전 이력 출처:</b> ${(safety.sources || []).map((s) => `<a href="${esc(s.url)}" rel="noopener">${esc(s.name)}</a> (${esc(s.license)})`).join(' · ')}. 리콜 기록은 그 브랜드의 특정 모델·제조 시기에 대한 공식 조치이며, 지금 파는 다른 제품이 위험하다는 뜻이 아닙니다. 기록이 없다는 것도 안전을 보증하지 않습니다.</p>
    <p class="tiny">GenRank.com 측정 주 ${md(week)} 시작 · 방법론 ${esc(cats[0]?.method)} · 안전 자료 ${esc(safetyStamp)} · 데이터 갱신: 매주 월요일 · 코드 MIT · <a href="https://github.com/ChrisKCM/ai-crosscheck-baby" rel="noopener">GitHub</a></p>
  </div>
</footer>
<script src="${rel}assets/app.js" type="module"></script>
</body>
</html>
`;
}

const weekTag = (c, what = '측정 주') => `<span class="stamp">${what} ${md(c.week)} 시작 · <a href="${grCat(c.key)}" rel="noopener">GenRank.com</a></span>`;

function catNav(active, rel) {
  return `<nav class="tabs" aria-label="카테고리">${cats.map((c) =>
    `<a href="${rel}${pathCat(c.key)}"${c.key === active ? ' aria-current="page"' : ''}>${esc(c.short)}</a>`).join('')}</nav>`;
}

function cellRow(it, c) {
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
  const cls = line.level;
  if (!it.brandKey) return `<div class="safe none"><span class="safe-badge">안전 이력 대조 전</span><span>브랜드 사전에 없는 항목이에요.</span></div>`;
  const recs = it.recs.slice(0, limit);
  const body = recs.length ? `<ul class="recs">${recs.map(recordHTML).join('')}</ul>${it.recs.length > limit || it.safety?.more ? `<p class="muted small">그 밖의 기록 ${it.recs.length - limit + (it.safety?.more || 0)}건은 브랜드 페이지와 원자료에서 볼 수 있어요.</p>` : ''}`
    : `<p class="muted small">${esc(it.brandName)} 이름으로 대조했어요 (${esc([...(brandByKey[it.brandKey]?.kr_brand || []).slice(0, 2), ...(brandByKey[it.brandKey]?.en || [])].join(', '))}). 자료 범위: ${esc(safetyStamp)}.</p>`;
  return `<details class="safe ${cls}"${open ? ' open' : ''}><summary><span class="safe-badge">${esc(line.badge)}</span><span>${line.text}</span></summary>${body}</details>`;
}

function itemHTML(it, c, rel) {
  return `<li class="item${it.all ? ' all' : ''}${it.few ? ' few' : ''}" id="e-${esc(it.slug)}" data-id="${esc(it.id)}" data-slug="${esc(it.slug)}" data-name="${esc(it.name)}" data-cat="${esc(c.key)}" data-rank="${it.rank}" data-week="${esc(c.week)}">
  <div class="it-head">
    <span class="rk">${it.rank}</span>
    <div class="it-name">
      <a class="nm" href="${rel}${pathBrand(it.slug)}">${esc(it.name)}</a>
      <div class="it-sub"><span class="agree${it.few ? ' low' : ''}" title="AI ${it.agree.of}곳 중 ${it.agree.count}곳이 4주 동안 한 번 이상 언급">AI ${it.agree.count}/${it.agree.of}</span><span class="mv ${it.move.kind}">${it.move.kind === 'same' ? '순위 유지' : it.move.kind === 'new' ? '새로 진입' : it.move.label}</span>${trendHTML(it)}${it.split ? '<span class="flag">AI마다 의견 갈림</span>' : ''}</div>
    </div>
    <button class="pick" type="button" aria-pressed="false">＋ 후보</button>
  </div>
  ${cellRow(it, c)}
  ${safetyBlock(it)}
  <div class="it-act"><a href="${grEnt(it.slug)}" rel="noopener">GenRank.com에서 보기 ↗</a><a href="${rel}${pathBrand(it.slug)}">브랜드 정리 보기</a></div>
</li>`;
}

function firstCheck(c, rel) {
  const h = c.head;
  const allNames = c.sum.all.slice(0, 3).map((r) => r.name);
  const few = c.items.filter((x) => x.few).sort((a, b) => a.agree.count - b.agree.count).slice(0, 2);
  const rec = c.items.filter((x) => x.safety?.child).length;
  return `<section class="check" aria-labelledby="chk-${c.key}">
  <h2 id="chk-${c.key}">먼저 확인할 것 <small>${esc(c.name)}</small></h2>
  <p class="check-lead">${h.html}</p>
  <ol class="check-list">
    <li><b>리콜 기록부터</b> 상위 10개 중 <b>${rec}개</b> 브랜드에 아이 관련 리콜 기록이 있어요.${h.target ? ` <a href="#e-${esc(h.target.slug)}">${esc(h.target.name)} 기록 보기</a>` : ''}</li>
    <li><b>AI 6곳이 다 말한 곳</b> ${c.sum.all.length ? `${c.sum.all.length}개${allNames.length ? ` — ${allNames.map(esc).join(', ')}${c.sum.all.length > 3 ? ' 등' : ''}` : ''}` : '이번 주엔 없어요. 답이 많이 갈리는 카테고리예요.'}</li>
    <li><b>한 번 더 볼 곳</b> ${few.length ? few.map((x) => `<a href="#e-${esc(x.slug)}">${esc(x.name)}</a>(AI ${x.agree.count}/${x.agree.of})`).join(', ') + ' — 일부 AI만 말했어요.' : `상위 10개 모두 AI ${fewMax(c.surfaces.length) + 1}곳 이상이 말했어요.`}</li>
  </ol>
  <p class="stamps">${weekTag(c)} <span class="stamp">안전 자료 ${esc(safetyStamp)}</span></p>
</section>`;
}

function sourcesHTML(c) {
  const ci = c.citations;
  if (!ci?.types?.length) return '';
  const TYPE_KO = { portal: '포털', social: 'SNS', community: '커뮤니티', directory: '리뷰·플레이스', shopping: '쇼핑몰', media: '언론', reference: '백과·자료', public: '공공기관', other: '기타' };
  const sh = typeShares(ci).filter((t) => t.share > 0);
  const pub = sh.find((t) => t.type === 'public');
  return `<section class="block" aria-labelledby="src-${c.key}">
  <h2 id="src-${c.key}">AI는 무엇을 보고 답했나</h2>
  <p class="sub">이번 주 답변이 인용한 출처 종류예요. 공공기관 자료는 ${pub ? `${Math.round(pub.share * 100)}%` : '0%'}였어요 — 리콜·인증 같은 안전 정보는 AI 답에 잘 안 나온다는 뜻이라, 위의 안전 이력을 따로 붙였어요.</p>
  <div class="bar">${sh.map((t) => `<span class="t-${t.type}" style="width:${(t.share * 100).toFixed(1)}%"></span>`).join('')}</div>
  <ul class="bar-legend">${sh.map((t) => `<li><i class="t-${t.type}"></i>${TYPE_KO[t.type] || t.type} ${Math.round(t.share * 100)}%</li>`).join('')}</ul>
  <ul class="domains">${(ci.domains || []).slice(0, 5).map((d) => `<li><span>${esc(d.domain)}</span><span>답변 ${d.responses}건 · AI ${d.models}곳</span></li>`).join('')}</ul>
  <p class="stamps">${weekTag(c)} <a class="stamp" href="${GR}/ko-kr/sources" rel="noopener">GenRank.com 출처 순위 ↗</a></p>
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
for (const dir of ['c', 'b', 'list']) await rm(new URL(`${dir}/`, root), { recursive: true, force: true });

const og = { site: SITE, pages: [] };

// Home
{
  const rel = '';
  const body = `<main id="main" class="wrap">
  <section class="intro">
    <h1>AI가 추천한 육아템, <em>리콜 기록</em>과 겹쳐 봤어요</h1>
    <p class="lede">ChatGPT·네이버·Gemini 등 AI 6곳이 추천한 브랜드(GenRank.com)를 국가기술표준원·미국 CPSC 리콜 자료와 맞춰, 사기 전에 <b>먼저 확인할 것</b>을 카테고리마다 한 장으로 보여 드려요.</p>
    <p class="fact">${fact.html}</p>
  </section>
  <h2 class="h-sec">카테고리를 고르세요</h2>
  <ul class="catcards">${cats.map((c) => `<li><a class="catcard" href="${pathCat(c.key)}">
    <span class="cc-name">${esc(c.short)}</span>
    <span class="cc-head">${c.head.plain}</span>
    <span class="cc-meta">리콜 기록 ${c.items.filter((x) => x.safety?.child).length}/${c.items.length} · AI 6곳 모두 ${c.sum.all.length}개 · 측정 주 ${md(c.week)}</span>
  </a></li>`).join('')}</ul>
  <section class="block how">
    <h2>이렇게 만들었어요</h2>
    <ol>
      <li><b>AI 추천</b>: GenRank.com API에서 카테고리별 상위 10개, AI 서비스 6곳의 4주 언급 수, 8주 순위, 인용 출처를 매주 받아요.</li>
      <li><b>안전 이력</b>: 브랜드 이름을 국표원 국내·해외 리콜 공개 파일과 미국 CPSC 리콜 API에 대조해요. 이름이 정확히 맞는 기록만, 날짜와 원문 링크를 붙여 보여 줘요.</li>
      <li><b>한계</b>: 국표원 공개 파일은 ${md(SRC.kats_kr?.from || '')}~${md(SRC.kats_kr?.to || '')} 기록이라 그 뒤 국내 리콜은 <a href="https://www.consumer.go.kr/user/ftc/consumer/recallInfo/621/selectRecallInfoInternalList.do" rel="noopener">소비자24 리콜정보</a>에서 확인하세요.</li>
    </ol>
  </section>
</main>`;
  og.pages.push({ file: 'og/home.png', kicker: 'AI 추천 × 공식 리콜 기록 · 육아용품 8개 카테고리', title: 'AI가 추천한 육아템, 리콜 기록과 겹쳐 봤어요', line: fact.plain, foot: `출처: GenRank.com (${md(week)} 주) · 국표원 · 미국 CPSC` });
  await emit('', page({
    path: '', depth: 0, og: 'og/home.png',
    title: 'AI가 추천한 육아템, 리콜 기록과 겹쳐 보기 | 육아템 AI 크로스체크',
    desc: `${fact.plain} 유모차·카시트, 아기침대, 젖병 소독기 등 8개 카테고리. 출처: GenRank.com, 국가기술표준원, 미국 CPSC.`,
    jsonld: { '@context': 'https://schema.org', '@type': 'WebSite', name: '육아템 AI 크로스체크', url: SITE, inLanguage: 'ko' },
    body,
  }));
}

// Category pages
for (const c of cats) {
  const rel = '../../';
  const body = `<main id="main" class="wrap">
  ${catNav(c.key, rel)}
  <div class="cat-top">
    <h1>${esc(c.name)} <small>AI 추천 상위 10 × 리콜 기록</small></h1>
    <a class="gr-link" href="${grCat(c.key)}" rel="noopener">GenRank.com 원본 순위 ↗</a>
  </div>
  ${firstCheck(c, rel)}
  <section class="block" aria-labelledby="rk-${c.key}">
    <div class="block-h"><h2 id="rk-${c.key}">AI가 자주 말한 순서</h2><button class="ghost" type="button" data-toggle="help-${c.key}" aria-expanded="false">읽는 법</button></div>
    <div class="help" id="help-${c.key}" hidden>
      <p><b>AI n/6</b>: 최근 4주(${md(c.window?.from_week || '')}~${md(c.window?.to_week || '')} 주) 동안 그 브랜드를 한 번이라도 말한 AI 수. <b>숫자 칸</b>: AI마다 답변 중 그 브랜드를 말한 비율(%), 진할수록 자주. <b>4주 순위</b>: 왼쪽이 오래된 주.</p>
      <p>순위는 AI 답변에 자주 나온 순서이고, 품질·판매량·안전성 순위가 아니에요. 안전 이력은 이름이 같은 브랜드의 공식 리콜 기록이에요.</p>
    </div>
    <div class="legend" aria-hidden="true"><span>칸 순서</span>${c.surfaces.map((s, i) => `<span>${i + 1} ${esc(s.name.replace('Gemini 3.5 Flash-Lite', 'Gemini').replace('Google AI Overviews', '구글 AI 개요').replace('Naver AI Briefing', '네이버 AI 브리핑').replace('Naver AI Tab', '네이버 AI탭').replace('Claude Haiku 5.5', 'Claude').replace('GPT-6 Luna', 'ChatGPT'))}</span>`).join('')}</div>
    <ol class="items">${c.items.map((it) => itemHTML(it, c, rel)).join('')}</ol>
    <p class="stamps">${weekTag(c, '순위 측정 주')} <span class="stamp">AI별 언급 ${md(c.window?.from_week || '')}~${md(c.window?.to_week || '')} 4주 합계</span> <span class="stamp">안전 자료 ${esc(safetyStamp)}</span></p>
  </section>
  ${sourcesHTML(c)}
  <section class="block" id="mylist">
    <div class="block-h"><h2>내 후보</h2><a class="ghost" href="${rel}list/">후보 모아 보기 →</a></div>
    <p class="sub">＋ 후보를 누르면 이 기기에 저장돼요. 후보 페이지에서 링크로 공유하고, 다음 주에 다시 열면 순위 변화와 새 리콜 기록을 알려 드려요.</p>
  </section>
</main>`;
  const desc = `${c.head.plain} ${c.name} AI 추천 상위 10개를 국표원·미국 CPSC 리콜 자료와 대조. 측정 주 ${md(c.week)}, 출처 GenRank.com.`;
  og.pages.push({ file: `og/c-${c.key}.png`, kicker: `${c.name} · AI 추천 × 리콜 기록`, title: c.head.ogTitle, line: c.head.ogLine, foot: `출처: GenRank.com (${md(c.week)} 주) · 국가기술표준원 · 미국 CPSC` });
  await emit(pathCat(c.key), page({
    path: pathCat(c.key), depth: 2, og: `og/c-${c.key}.png`,
    title: `${c.name} AI 추천 브랜드 리콜 기록 대조 (${md(c.week)} 주) | 육아템 AI 크로스체크`, desc,
    jsonld: {
      '@context': 'https://schema.org', '@type': 'ItemList', name: `${c.name} — AI가 자주 추천한 브랜드 (GenRank.com ${c.week} 주)`,
      itemListElement: c.items.map((it) => ({ '@type': 'ListItem', position: it.rank, name: it.name, url: SITE + pathBrand(it.slug) })),
    },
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
  <h1 class="b-title">${esc(it.name)}</h1>
  <p class="b-lead">${esc(c.name)}에서 AI가 자주 말한 순서 <b>${it.rank}위</b>, AI 6곳 중 <b>${it.agree.count}곳</b>이 4주 안에 언급. ${line.text}</p>
  <div class="it-act big"><a href="${grEnt(it.slug)}" rel="noopener">GenRank.com 브랜드 페이지 ↗</a><a href="${grCat(c.key)}" rel="noopener">GenRank.com 카테고리 순위 ↗</a><button class="pick solo" type="button" data-id="${esc(it.id)}" data-slug="${esc(it.slug)}" data-name="${esc(it.name)}" data-cat="${esc(c.key)}" data-rank="${it.rank}" data-week="${esc(c.week)}">＋ 후보</button></div>
  <section class="block"><h2>AI 서비스별 언급 (4주)</h2>${cellRow(it, c)}<div class="legend" aria-hidden="true">${c.surfaces.map((s, i) => `<span>${i + 1} ${esc(s.name)}</span>`).join('')}</div>
    <p class="stamps"><span class="stamp">집계 ${md(c.window?.from_week || '')}~${md(c.window?.to_week || '')} · <a href="${grEnt(it.slug)}" rel="noopener">GenRank.com</a></span></p></section>
  <section class="block"><h2>순위 추이</h2>${hist}<p class="stamps">${weekTag(c, '최근 측정 주')}</p></section>
  <section class="block"><h2>안전 이력</h2>${safetyBlock(it, { open: true, limit: 12 })}<p class="stamps"><span class="stamp">안전 자료 ${esc(safetyStamp)}</span></p></section>
</main>`;
    const desc = `${it.name}: ${c.name} AI 추천 ${it.rank}위(GenRank.com ${md(c.week)} 주), AI 6곳 중 ${it.agree.count}곳 언급. ${line.plain}`;
    og.pages.push({ file: `og/b-${it.id.slice(0, 8)}.png`, kicker: `${c.name} · ${it.rank}위 · AI ${it.agree.count}/${it.agree.of}`, title: it.name, line: line.plain, foot: `출처: GenRank.com (${md(c.week)} 주) · 국가기술표준원 · 미국 CPSC` });
    const p = pathBrand(it.slug);
    const fsPath = `b/${it.slug}/`;
    await emit(fsPath, page({ path: p, depth: 2, og: `og/b-${it.id.slice(0, 8)}.png`, title: `${it.name} — AI 추천 ${it.agree.count}/6곳 · 리콜 기록 대조 | 육아템 AI 크로스체크`, desc, body }));
    brandPages.push(p);
  }
}

// Candidate list page (dynamic: reads data/site.json; works from a shared ?p= link)
await emit('list/', page({
  path: 'list/', depth: 1, og: 'og/home.png', noindex: true,
  title: '내 후보 리스트 | 육아템 AI 크로스체크', desc: '저장한 육아템 후보의 AI 추천 순위 변화와 리콜 기록을 한 번에 봐요. 링크로 공유할 수 있어요.',
  body: `<main id="main" class="wrap">
  <h1 class="b-title">내 후보 리스트</h1>
  <p class="b-lead" id="listLead">카테고리 화면에서 ＋ 후보를 누르면 여기에 모여요.</p>
  <div id="listStatus" class="status" aria-live="polite"><div class="skel"></div><div class="skel"></div></div>
  <ol id="listItems" class="items compact"></ol>
  <div class="share" id="shareBox" hidden>
    <button class="primary" type="button" id="shareBtn">후보 링크 복사</button>
    <p class="muted small" id="shareMsg">링크를 받은 사람도 같은 후보와 리콜 기록을 볼 수 있어요.</p>
  </div>
  <p class="stamps"><span class="stamp">측정 주 ${md(week)} 시작 · <a href="${GR}/ko-kr" rel="noopener">GenRank.com</a></span> <span class="stamp">안전 자료 ${esc(safetyStamp)}</span></p>
</main>`,
}));

// data/site.json for the list page and the client
const site = {
  week, generated: manifest.generated_at, mock: !!manifest.mock, safetyStamp,
  cats: cats.map((c) => ({ key: c.key, name: c.name, week: c.week })),
  items: Object.fromEntries(cats.flatMap((c) => c.items.map((it) => [it.slug, {
    id: it.id, name: it.name, cat: c.key, catName: c.name, rank: it.rank, agree: it.agree.count, of: it.agree.of,
    safety: safetyLine(it), latest: it.recs.find((r) => r.child && r.via === 'brand')?.date || null,
    gr: grEnt(it.slug), page: pathBrand(it.slug),
  }]))),
};
await writeFile(new URL('data/site.json', root), JSON.stringify(site));
await writeFile(new URL('data/og.json', root), JSON.stringify(og, null, 1));

// sitemap + robots
const urls = ['', ...cats.map((c) => pathCat(c.key)), ...brandPages];
await writeFile(new URL('sitemap.xml', root), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${week}</lastmod><changefreq>weekly</changefreq></url>`).join('\n')}
</urlset>
`);
await writeFile(new URL('robots.txt', root), `User-agent: *\nAllow: /\nDisallow: /list/\n\nSitemap: ${SITE}sitemap.xml\n`);
await writeFile(new URL('.nojekyll', root), '');
console.log(`built ${outFiles.length} files: home, ${cats.length} categories, ${brandPages.length} brand pages, list; sitemap ${urls.length} urls`);
