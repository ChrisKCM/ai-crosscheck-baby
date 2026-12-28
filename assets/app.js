// 육아템 AI 크로스체크 — progressive enhancement over the prerendered pages.
// Everything a visitor or a search engine needs is already in the HTML, and every next step is a plain link
// (GenRank.com, the recall notice, list/?add=, the page address). This file adds: the "지금 사려는 것" search on
// the home page, the candidate list on this device, sharing, and the "읽는 법" toggles.
// The browser never calls the GenRank.com API and never sees a key: it reads data/site.json, built weekly.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ROOT = document.body.dataset.root || '';
const LS = 'gr-crosscheck-list-v2';
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (iso) => { if (!iso) return ''; const [y, m, d] = String(iso).split('-'); return `${y}.${Number(m)}.${Number(d)}`; };
import { renderLoadingState, renderEmptyState, renderErrorState, renderStaleNotice } from './states.js';   // 화면 상태 처리
const norm = (t) => String(t || '').toLowerCase().normalize('NFC').replace(/[\s()·\-_.,'"/]+/g, '');

/** fetch + JSON with a 10 s timeout. Errors carry err.kind (offline | timeout | http | data) for renderErrorState(). */
export async function getJSON(url, ms = 10000) {
  const fail = (kind, message) => Object.assign(new Error(message), { kind });
  if (navigator.onLine === false) throw fail('offline', '오프라인');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    let r;
    try { r = await fetch(url, { signal: ctrl.signal, cache: 'no-cache' }); }
    catch (e) { throw e.name === 'AbortError' ? fail('timeout', '응답이 10초 넘게 없어요') : fail(navigator.onLine === false ? 'offline' : 'http', e.message); }
    if (!r.ok) throw fail('http', `HTTP ${r.status}`);
    try { return await r.json(); } catch { throw fail('data', '자료 파일을 읽을 수 없어요 (JSON)'); }
  } finally { clearTimeout(timer); }
}
/** The weekly snapshot must have a week and at least one category with brands; otherwise it is treated as broken data. */
function checkSite(site) {
  const n = site && site.items ? Object.keys(site.items).length : 0;
  if (!site || !Array.isArray(site.cats) || !site.cats.length || !n) throw Object.assign(new Error('점검 자료가 비어 있어요 (site.json)'), { kind: 'data' });
  return site;
}
let sitePromise = null;
const loadSite = () => (sitePromise ||= getJSON(`${ROOT}data/site.json`).then(checkSite).catch((e) => { sitePromise = null; throw e; }));
// 오래된 자료 안내: every page carries the data week and build health on <body> and an empty #dataState slot under
// the masthead (scripts/build.mjs page()), so the notice needs no extra download and still appears if the weekly
// refresh stops running (the age is counted on the visitor's clock).
try { renderStaleNotice({ week: document.body.dataset.week, edition: document.body.dataset.edition, health: JSON.parse(document.body.dataset.health || '{}') }); } catch { /* notice is optional */ }

const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } };
const save = (l) => { try { localStorage.setItem(LS, JSON.stringify(l)); } catch { /* private mode: list lives for this page only */ } };

function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('on'), 2400);
}

function syncButtons() {
  const l = load();
  const n = $('#navCount'); if (n) n.textContent = l.length;
  for (const b of $$('.pick')) {
    const slug = b.dataset.slug || b.closest('.item')?.dataset.slug;
    const on = l.some((x) => x.slug === slug);
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? '✓ 후보에 담김' : '＋ 후보에 담기';
  }
}

function toggle(b) {
  const src = b.dataset.slug ? b.dataset : b.closest('.item').dataset;
  const l = load();
  const i = l.findIndex((x) => x.slug === src.slug);
  if (i >= 0) { l.splice(i, 1); toast('후보에서 뺐어요'); }
  else { l.push({ slug: src.slug, id: src.id, name: src.name, cat: src.cat, rank: Number(src.rank), week: src.week, saved: new Date().toISOString().slice(0, 10) }); toast(`후보에 담았어요 (${l.length}개) · 다음 주에 바뀐 점을 알려 드려요`); }
  save(l); syncButtons();
}

async function share(a) {
  const url = a.href, title = a.dataset.title || document.title;
  try {
    if (navigator.share) { await navigator.share({ title, text: title, url }); return; }
    await navigator.clipboard.writeText(`${title}\n${url}`);
    toast('링크를 복사했어요. 메신저에 붙여 넣어 보내세요.');
  } catch (e) {
    if (e?.name !== 'AbortError') location.href = url;
  }
}

document.addEventListener('click', (e) => {
  const pick = e.target.closest('.pick');
  if (pick) { e.preventDefault(); toggle(pick); return; }
  const sh = e.target.closest('[data-share]');
  if (sh) { e.preventDefault(); share(sh); return; }
  const tr = e.target.closest('[data-toggle]');
  if (tr) {
    const el = document.getElementById(tr.dataset.toggle);
    el.hidden = !el.hidden; tr.setAttribute('aria-expanded', String(!el.hidden));
  }
});
syncButtons();

// ---------- home: "지금 사려는 것" ----------
const dots = (n, of) => `<span class="dots" aria-hidden="true">${'●'.repeat(n)}${'○'.repeat(Math.max(0, of - n))}</span>`;

/** Same markup as slip() in scripts/build.mjs. */
function slipHTML(slug, it, site, label = '점검 결과') {
  const s = it.safety;
  return `<article class="slip" data-block="slip-${esc(slug)}">
  <header class="slip-h"><span>${esc(label)} · ${esc(it.catShort)}</span><a class="mono" href="${esc(it.grWeek)}" rel="noopener">GenRank.com ${esc(it.ed)} 주</a></header>
  <h3 class="slip-name"><a href="${ROOT}${it.page}">${esc(it.name)}</a></h3>
  <dl class="slip-rows">
    <div><dt>AI 추천</dt><dd><b>${it.agree}/${it.of}곳</b> ${dots(it.agree, it.of)} <span class="muted">${esc(it.catShort)} ${it.rank}위</span></dd></div>
    <div><dt>리콜 기록</dt><dd><span class="verdict v-${esc(s.level)}">${esc(s.badge)}</span></dd></div>
  </dl>
  <p class="slip-text">${s.text}</p>
  <nav class="acts" aria-label="${esc(it.name)} 다음 행동">
    <a class="act act-gr" href="${esc(it.gr)}" rel="noopener">GenRank에서 AI 답변 보기 ↗</a>
    ${it.rec ? `<a class="act act-rec" href="${esc(it.rec)}" rel="noopener">리콜 원문 보기 ↗</a>` : `<a class="act act-rec" href="${ROOT}${it.page}#safety">대조한 리콜 자료 보기</a>`}
    <a class="act act-pick pick" role="button" aria-pressed="false" href="${ROOT}list/?add=${encodeURIComponent(slug)}" data-id="${esc(it.id)}" data-slug="${esc(slug)}" data-name="${esc(it.name)}" data-cat="${esc(it.cat)}" data-rank="${it.rank}" data-week="${esc(site.week)}">＋ 후보에 담기</a>
    <a class="act act-share" href="${esc(site.site + it.page)}" data-share data-title="${esc(`${it.name} — AI ${it.agree}/${it.of}곳 추천 · ${s.badge}`)}">공유</a>
  </nav>
</article>`;
}

function catHTML(c, site) {
  const tops = c.top.map((slug) => [slug, site.items[slug]]).filter(([, x]) => x);
  return `<article class="slip" data-block="slipcat-${esc(c.key)}">
  <header class="slip-h"><span>카테고리 점검표</span><a class="mono" href="${esc(c.grWeek)}" rel="noopener">GenRank.com ${esc(c.ed)} 주</a></header>
  <h3 class="slip-name"><a href="${ROOT}${c.page}">${esc(c.name)}</a></h3>
  <dl class="slip-rows"><div><dt>리콜 기록</dt><dd><b>${c.recalls}</b>/${c.n} 브랜드</dd></div></dl>
  <p class="slip-text">${esc(c.head)}</p>
  ${tops.length ? `<p class="finder-try"><span>기록 있는 곳</span>${tops.map(([slug, x]) => `<a class="try" href="${ROOT}${x.page}" data-q="${esc(x.name)}">${esc(x.name)}</a>`).join('')}</p>` : ''}
  <nav class="acts" aria-label="${esc(c.name)} 다음 행동">
    <a class="act act-rec" href="${ROOT}${c.page}">상위 10개 점검표 열기 →</a>
    <a class="act act-gr" href="${esc(c.gr)}" rel="noopener">GenRank.com 순위 보기 ↗</a>
  </nav>
</article>`;
}

function search(site, q) {
  const n = norm(q);
  if (n.length < 1) return [];
  const out = [];
  for (const c of site.cats) {
    const words = [c.name, c.short, ...c.words].map(norm);
    const hit = words.some((w) => w === n) ? 3 : words.some((w) => w.startsWith(n) || (n.length >= 2 && (w.includes(n) || n.includes(w)))) ? 2 : 0;
    if (hit) out.push({ kind: 'cat', key: c.key, label: c.short, sub: `카테고리 · 리콜 기록 ${c.recalls}/${c.n}`, score: hit + 0.5 });
  }
  for (const [slug, it] of Object.entries(site.items)) {
    const names = [it.name, ...(it.alias || [])].map(norm);
    const hit = names.some((w) => w === n) ? 3 : names.some((w) => w.startsWith(n)) ? 2.5 : names.some((w) => (n.length >= 2 && w.includes(n)) || (w.length >= 2 && n.includes(w))) ? 2 : 0;
    if (hit) out.push({ kind: 'item', slug, label: it.name, sub: `${it.catShort} ${it.rank}위 · AI ${it.agree}/${it.of} · ${it.safety.badge}`, score: hit - it.rank / 100 });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

async function finder() {
  const form = $('#finder'); if (!form) return;
  const input = $('#q'), list = $('#suggest'), slot = $('#verdict');
  let results = [], active = -1;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
  const show = async (r, site) => {
    slot.innerHTML = r.kind === 'cat' ? catHTML(site.cats.find((c) => c.key === r.key), site) : slipHTML(r.slug, site.items[r.slug], site);
    syncButtons();
    const u = new URL(location.href); u.searchParams.set('q', r.label); history.replaceState(null, '', u);
    slot.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  // 빈 결과 → renderEmptyState (assets/states.js): close names = items sharing the first 2 letters, + all categories.
  const none = (q, site) => {
    const head = norm(q).slice(0, 2);
    const close = head.length < 2 ? [] : Object.values(site.items).filter((x) => [x.name, ...(x.alias || [])].some((w) => norm(w).includes(head))).slice(0, 4);
    renderEmptyState(slot, q, { site, close });
  };
  // 오류 → renderErrorState with a 다시 시도 button that runs the same search again.
  const fail = (e) => renderErrorState(slot, e, { onRetry: () => form.requestSubmit() });
  // 느린 응답 → renderLoadingState only when the data is not in memory yet (first search on a slow connection).
  const withLoading = async () => {
    let stop = () => {}; let pending = true;
    const t = setTimeout(() => { if (pending) stop = renderLoadingState(slot); }, 150);
    try { return await loadSite(); } finally { pending = false; clearTimeout(t); stop(); }
  };
  const render = () => {
    list.innerHTML = results.map((r, i) => `<li role="option" id="sg-${i}" aria-selected="${i === active}" data-i="${i}"><b>${esc(r.label)}</b><span>${esc(r.sub)}</span></li>`).join('');
    list.hidden = !results.length; input.setAttribute('aria-expanded', String(!!results.length));
    input.setAttribute('aria-activedescendant', active >= 0 ? `sg-${active}` : '');
  };
  input.addEventListener('input', async () => {
    try { const site = await loadSite(); results = search(site, input.value); active = -1; render(); } catch { /* shown on submit */ }
  });
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { active = (active + 1) % results.length; render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = (active - 1 + results.length) % results.length; render(); e.preventDefault(); }
    else if (e.key === 'Escape') close();
  });
  list.addEventListener('mousedown', (e) => e.preventDefault());
  list.addEventListener('click', async (e) => {
    const li = e.target.closest('li'); if (!li) return;
    const r = results[Number(li.dataset.i)]; input.value = r.label; close();
    try { show(r, await withLoading()); } catch (err) { fail(err); }
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim(); if (!q) { input.focus(); return; }
    try {
      const site = await withLoading();
      const r = active >= 0 ? results[active] : search(site, q)[0];
      close();
      if (r) { input.value = r.label; show(r, site); } else none(q, site);
    } catch (err) { fail(err); }
  });
  form.addEventListener('click', async (e) => {
    const a = e.target.closest('a.try'); if (!a) return;
    e.preventDefault(); input.value = a.dataset.q; form.requestSubmit();
  });
  slot.addEventListener('click', (e) => {
    const a = e.target.closest('a.try'); if (!a) return;
    e.preventDefault(); input.value = a.dataset.q; form.requestSubmit();
  });
  const q0 = new URLSearchParams(location.search).get('q');
  if (q0) { input.value = q0; form.requestSubmit(); }
}
finder();

// ---------- list page ----------
if ($('#listItems')) listPage();

async function listPage() {
  const status = $('#listStatus');
  const params = new URLSearchParams(location.search);
  const shared = (params.get('p') || '').split(',').map((s) => s.trim()).filter(Boolean);
  let site;
  const stop = renderLoadingState(status, { label: '후보 정보를 불러오는 중이에요' });   // 느린 응답
  try { site = await loadSite(); }
  catch (e) {
    stop();
    renderErrorState(status, e, { what: '후보 정보', onRetry: () => listPage() });       // 오류 + 다시 시도
    return;
  }
  stop();
  // ?add=slug: the "＋ 후보에 담기" link works without JavaScript on the page it came from.
  const add = params.get('add');
  if (add && site.items[add]) {
    const l = load(), now = site.items[add];
    if (!l.some((x) => x.slug === add)) { l.push({ slug: add, id: now.id, name: now.name, cat: now.cat, rank: now.rank, week: site.week, saved: new Date().toISOString().slice(0, 10) }); save(l); }
    toast(`${now.name}을(를) 후보에 담았어요`);
    params.delete('add'); history.replaceState(null, '', `${location.pathname}${params.toString() ? `?${params}` : ''}`);
  }
  // v1 lists (before 2026-12-27) stored only ids: map them to slugs.
  try {
    const v1 = JSON.parse(localStorage.getItem('gr-crosscheck-list-v1') || '[]');
    if (v1.length && !load().length) {
      const byId = Object.fromEntries(Object.entries(site.items).map(([slug, x]) => [x.id, slug]));
      save(v1.filter((x) => byId[x.id]).map((x) => ({ slug: byId[x.id], id: x.id, name: x.name, cat: x.cat, rank: x.rank, week: x.week, saved: x.week })));
    }
  } catch { /* ignore */ }
  syncButtons();

  const mine = load();
  const viewingShared = shared.length > 0;
  const entries = viewingShared ? shared.map((slug) => ({ slug })) : mine;
  status.innerHTML = '';
  $('#listLead').textContent = viewingShared
    ? `공유받은 후보 ${entries.length}개예요. 이번 주 순위와 리콜 기록을 함께 보여 드려요.`
    : `저장한 후보의 GenRank.com ${site.edition} 주 순위와 리콜 기록이에요. 저장한 뒤 바뀐 점을 표시해요.`;
  const ul = $('#listItems');
  if (!entries.length) {
    // 빈 결과 (no saved candidates yet)
    ul.innerHTML = `<li class="state state-empty" data-state="empty"><p class="state-title">아직 저장한 후보가 없어요</p><p class="state-msg">첫 화면에서 사려는 것을 찾고 ＋ 후보에 담기를 누르면 여기에 모여요. 다음 주에 다시 열면 순위 변화와 새 리콜 기록을 알려 드려요.</p><p class="state-act"><a class="act act-gr" href="${ROOT}">사려는 것 찾으러 가기</a></p></li>`;
    return;
  }
  ul.innerHTML = entries.map((e) => {
    const now = site.items[e.slug];
    if (!now) return `<li class="item"><div class="it-head"><span class="rk">–</span><div class="it-name"><b class="nm">${esc(e.name || e.slug)}</b><div class="it-sub">이번 주 상위 10개 밖이거나 이름이 바뀌었어요.</div></div></div></li>`;
    let moved = '';
    if (!viewingShared && e.rank) {
      const d = e.rank - now.rank;
      moved = e.week === site.week ? `저장할 때와 같은 주(${site.edition}) 자료예요. 다음 갱신 ${md(site.next)}.`
        : d > 0 ? `저장할 때 ${e.rank}위 → 지금 ${now.rank}위 <b class="up">▲${d}</b>` : d < 0 ? `저장할 때 ${e.rank}위 → 지금 ${now.rank}위 <b class="down">▼${-d}</b>` : `저장할 때와 같은 ${now.rank}위`;
      if (now.latest && e.saved && now.latest > e.saved) moved += ` · <b class="new">저장 뒤 새 리콜 기록 (${md(now.latest)})</b>`;
    }
    return `<li class="item" data-slug="${esc(e.slug)}" data-id="${esc(now.id)}" data-name="${esc(now.name)}" data-cat="${esc(now.cat)}" data-rank="${now.rank}" data-week="${esc(site.week)}">
      <div class="it-head"><span class="rk">${now.rank}</span><div class="it-name"><a class="nm" href="${ROOT}${now.page}">${esc(now.name)}</a>
      <div class="it-sub"><span>${esc(now.catName)}</span><span class="agree${now.agree <= now.of - 2 ? ' low' : ''}">AI ${now.agree}/${now.of}</span></div></div></div>
      ${moved ? `<p class="moved">${moved}</p>` : ''}
      <div class="safe ${now.safety.level}"><span class="safe-badge">${esc(now.safety.badge)}</span><span>${esc(now.safety.plain)}</span></div>
      <nav class="acts" aria-label="${esc(now.name)} 다음 행동">
        <a class="act act-gr" href="${esc(now.gr)}" rel="noopener">GenRank에서 AI 답변 보기 ↗</a>
        ${now.rec ? `<a class="act act-rec" href="${esc(now.rec)}" rel="noopener">리콜 원문 보기 ↗</a>` : `<a class="act act-rec" href="${ROOT}${now.page}#safety">대조한 리콜 자료 보기</a>`}
        <a class="act act-pick pick" role="button" aria-pressed="false" href="#" data-slug="${esc(e.slug)}" data-id="${esc(now.id)}" data-name="${esc(now.name)}" data-cat="${esc(now.cat)}" data-rank="${now.rank}" data-week="${esc(site.week)}">＋ 후보에 담기</a>
        <a class="act act-share" href="${esc(site.site + now.page)}" data-share data-title="${esc(`${now.name} — AI ${now.agree}/${now.of}곳 추천 · ${now.safety.badge}`)}">공유</a>
      </nav>
    </li>`;
  }).join('');
  syncButtons();

  const box = $('#shareBox'); box.hidden = false;
  const btn = $('#shareBtn');
  if (viewingShared) {
    btn.textContent = '이 후보를 내 리스트에 담기';
    btn.onclick = () => {
      const l = load();
      for (const e of entries) {
        const now = site.items[e.slug];
        if (now && !l.some((x) => x.slug === e.slug)) l.push({ slug: e.slug, id: now.id, name: now.name, cat: now.cat, rank: now.rank, week: site.week, saved: new Date().toISOString().slice(0, 10) });
      }
      save(l); syncButtons(); $('#shareMsg').textContent = `내 후보에 담았어요 (${l.length}개).`;
    };
  } else {
    btn.onclick = async () => {
      const url = `${location.origin}${location.pathname}?p=${load().map((x) => encodeURIComponent(x.slug)).join(',')}`;
      try { await navigator.clipboard.writeText(url); $('#shareMsg').textContent = '링크를 복사했어요. 메신저에 붙여 넣어 보내세요.'; }
      catch { $('#shareMsg').innerHTML = `이 링크를 복사해 보내세요: <a href="${esc(url)}">${esc(url)}</a>`; }
    };
  }
}
