// AI 말 바뀜 일지 — progressive enhancement over the prerendered pages.
// Everything a visitor or a search engine needs is already in the HTML, and every brand name is a plain link (its
// brand page or its row in the category diary). This file adds: the bottom sheet for a brand, the compare box on this
// device (+ a shareable ?b= address for one comparison), sharing, the "바뀌면 알림" panel, the "since you last
// looked" line, and brand search on the home page.
// The browser never calls the GenRank.com API and never sees a key: it reads data/site.json, built weekly.
import { renderLoadingState, renderEmptyState, renderErrorState, renderStaleNotice } from './states.js';   // 화면 상태 처리
import { chatHTML } from './chat.js';   // AI 6명 단톡방 다시보기 + 다음 달 예보

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ROOT = document.body.dataset.root || '';
const WEEK = document.body.dataset.week || '';
const LS = 'gr-diary-compare-v1';
const SEEN = 'gr-diary-seen-v1';
const MAX = 3;
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (iso) => { if (!iso) return ''; const [, m, d] = String(iso).split('-'); return `${Number(m)}.${Number(d)}`; };
const norm = (t) => String(t || '').toLowerCase().normalize('NFC').replace(/[\s()·\-_.,'"/’]+/g, '');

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
function checkSite(site) {
  const n = site && site.brands ? Object.keys(site.brands).length : 0;
  if (!site || !Array.isArray(site.cats) || !site.cats.length || !n) throw Object.assign(new Error('일지 자료가 비어 있어요 (site.json)'), { kind: 'data' });
  return site;
}
let sitePromise = null;
const loadSite = () => (sitePromise ||= getJSON(`${ROOT}data/site.json`).then(checkSite).catch((e) => { sitePromise = null; throw e; }));
try { renderStaleNotice({ week: WEEK, edition: document.body.dataset.edition, health: JSON.parse(document.body.dataset.health || '{}') }); } catch { /* optional */ }

const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } };
const save = (l) => { try { localStorage.setItem(LS, JSON.stringify(l)); } catch { /* private mode */ } };

function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('on'), 2600);
}

function syncButtons() {
  const l = load();
  for (const n of $$('.cmpCount')) n.textContent = l.length;
  for (const b of $$('[data-cmp]')) {
    const on = l.some((x) => x.key === b.dataset.cmp);
    b.setAttribute('aria-pressed', String(on));
    if (b.classList.contains('ab')) b.lastChild.textContent = on ? '담김' : '담기';
    else b.textContent = on ? (b.classList.contains('cmp-btn') ? '✓ 담김' : '✓ 비교함에 담김') : (b.classList.contains('cmp-btn') ? '＋ 비교' : '＋ 비교함에 담기');
  }
}

async function toggleCompare(key) {
  const l = load();
  const i = l.findIndex((x) => x.key === key);
  if (i >= 0) { l.splice(i, 1); save(l); syncButtons(); toast('비교함에서 뺐어요'); return; }
  let b = null;
  try { b = (await loadSite()).brands[key]; } catch { /* still save the key */ }
  if (l.length >= MAX) l.shift();
  l.push({ key, name: b?.name || key, n: b ? b.series.at(-1) : null, week: WEEK, at: new Date().toISOString().slice(0, 10) });
  save(l); syncButtons();
  toast(l.length >= 2 ? `비교함 ${l.length}개 · 비교함에서 나란히 볼 수 있어요` : '비교함에 담았어요 · 하나 더 담으면 나란히 비교해요');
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

// ---------- bottom sheet: one brand's diary at a glance ----------
const stripHTML = (series) => `<span class="strip" aria-hidden="true">${series.map((n) => `<i style="--h:${n}" class="${n >= 4 ? 'hi' : n === 0 ? 'zero' : ''}"></i>`).join('')}</span>`;
let lastFocus = null;
function closeSheet() {
  const s = $('#sheet'), bk = $('#sheetBack');
  if (!s || s.hidden) return;
  s.hidden = true; bk.hidden = true; document.body.classList.remove('sheet-open');
  lastFocus?.focus?.();
}
async function openSheet(key, fallbackHref) {
  const s = $('#sheet'), bk = $('#sheetBack');
  if (!s) { location.href = fallbackHref; return; }
  lastFocus = document.activeElement;
  s.hidden = false; bk.hidden = false; document.body.classList.add('sheet-open');
  const stop = renderLoadingState(s, { label: '브랜드 기록을 불러오는 중이에요' });   // 느린 응답
  let site;
  try { site = await loadSite(); }
  catch (e) { stop(); renderErrorState(s, e, { what: '브랜드 기록', onRetry: () => openSheet(key, fallbackHref) }); return; }   // 오류 + 다시 시도
  stop();
  const b = site.brands[key];
  if (!b) { location.href = fallbackHref; return; }
  const cat = site.cats.find((c) => c.code === b.cat);
  const now = b.series.at(-1), prev = b.series.at(-2);
  s.innerHTML = `<div class="sheet-grip" aria-hidden="true"></div>
  <header class="sheet-h"><p class="kicker">${esc(b.catName)}${b.rank ? ` · 이번 주 ${b.rank}위` : ''}</p><h2 id="sheetTitle">${esc(b.name)}</h2><button class="sheet-x" type="button" aria-label="닫기">✕</button></header>
  <p class="verdict-line t-${esc(b.label.tone)}"><span class="badge">${esc(b.label.badge)}</span> ${esc(b.label.text)} <span class="hand">${esc(b.label.advice)}</span></p>
  ${stripHTML(b.series)}
  <p class="weeks-axis"><span>${md(cat?.weeks?.[0])}</span><span>${md(cat?.weeks?.at(-1))} 주</span></p>
  <p class="small">이번 주 추천한 AI <b>${now}곳</b>${prev != null ? ` (지난주 ${prev}곳)` : ''}${b.inNow.length ? ` · 새로 넣은 AI: ${b.inNow.map(esc).join(', ')}` : ''}${b.outNow.length ? ` · 뺀 AI: ${b.outNow.map(esc).join(', ')}` : ''}</p>
  <p class="small"><span class="verdict v-${esc(b.safety.level)} sm">${esc(b.safety.badge)}</span> ${esc(b.safety.text)}</p>
  <nav class="acts" aria-label="${esc(b.name)} 다음 행동">
    <button class="act act-cmp" type="button" data-cmp="${esc(key)}" aria-pressed="false">＋ 비교함에 담기</button>
    <a class="act act-share" href="${esc(site.site + (b.page || b.catPage))}" data-share data-title="${esc(`${b.name} — ${b.label.badge} (AI 말 바뀜 일지)`)}">공유</a>
    <a class="act act-gr" href="${esc(b.gr)}" rel="noopener">AI 답변 원문 (GenRank) ↗</a>
    ${b.rec ? `<a class="act act-rec" href="${esc(b.rec)}" rel="noopener">리콜 원문 ↗</a>` : `<a class="act act-more" href="${ROOT}${esc(b.page || b.catPage)}">${b.page ? '브랜드 일지 전체' : '분야 일지 보기'} →</a>`}
  </nav>
  <p class="stamps"><a class="stamp" href="${esc(b.grWeek)}" rel="noopener">측정 GenRank.com ${esc(site.edition)} 주 ↗</a></p>`;
  syncButtons();
  s.querySelector('.sheet-x').focus();
}

document.addEventListener('click', (e) => {
  const cmp = e.target.closest('[data-cmp]');
  if (cmp) { e.preventDefault(); toggleCompare(cmp.dataset.cmp); return; }
  const bn = e.target.closest('a[data-brand]');
  if (bn && !e.metaKey && !e.ctrlKey) { e.preventDefault(); openSheet(bn.dataset.brand, bn.href); return; }
  const ck = e.target.closest('[data-chat-key]');
  if (ck && $('#chatSlot') && !e.metaKey && !e.ctrlKey) { e.preventDefault(); openChat(ck.dataset.chatKey, ck.href); return; }
  const sh = e.target.closest('[data-share]');
  if (sh) { e.preventDefault(); share(sh); return; }
  const al = e.target.closest('[data-alert]');
  if (al) {
    const box = $('#alerts');
    if (box) { e.preventDefault(); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); box.classList.add('flash'); setTimeout(() => box.classList.remove('flash'), 1400); }
    return;
  }
  if (e.target.closest('.sheet-x') || e.target.id === 'sheetBack') closeSheet();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
syncButtons();

// ---------- "since you last looked" (this device only) ----------
(() => {
  const box = $('#sinceSeen'); if (!box || !WEEK) return;
  let seen = null; try { seen = localStorage.getItem(SEEN); } catch { /* ignore */ }
  if (seen && seen < WEEK) {
    const weeks = Math.round((Date.parse(WEEK) - Date.parse(seen)) / (7 * 864e5));
    box.hidden = false;
    box.innerHTML = `<p class="since-in"><b>새 일기 ${weeks}주치</b> 지난번 보신 ${md(seen)} 주 뒤로 AI 답이 다시 측정됐어요. <a href="${ROOT}#diary">이번 주 일기 보기</a></p>`;
  }
  try { localStorage.setItem(SEEN, WEEK); } catch { /* ignore */ }
})();

// ---------- home: brand search ----------
function search(site, q) {
  const n = norm(q); if (!n) return [];
  const out = [];
  for (const c of site.cats) {
    const words = [c.name, c.short, ...c.words].map(norm);
    if (words.some((w) => w === n || w.startsWith(n) || (n.length >= 2 && (w.includes(n) || n.includes(w))))) out.push({ kind: 'cat', c, score: 3 });
  }
  for (const [key, b] of Object.entries(site.brands)) {
    const w = norm(b.name);
    const hit = w === n ? 3 : w.startsWith(n) ? 2.5 : n.length >= 2 && w.includes(n) ? 2 : 0;
    if (hit) out.push({ kind: 'brand', key, b, score: hit + (b.rank ? 0.5 - b.rank / 100 : 0) + b.series.at(-1) / 100 });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 6);
}
function resultHTML(r) {
  if (r.kind === 'cat') return `<li class="res"><a href="${ROOT}${esc(r.c.page)}"><b>${esc(r.c.name)} 일지</b><span>이번 주 AI 6곳이 ${r.c.toggles ?? '-'}번 말을 바꿨어요</span></a></li>`;
  const b = r.b;
  return `<li class="res"><a href="${ROOT}${esc(b.page || b.catPage)}" data-chat-key="${esc(r.key)}"><b>${esc(b.name)}</b><span>${esc(b.catShort)} · <em class="t-${esc(b.label.tone)}">${esc(b.label.badge)}</em> · 이번 주 AI ${b.series.at(-1)}곳</span>${stripHTML(b.series)}</a></li>`;
}
function finder() {
  const form = $('#finder'); if (!form) return;
  const input = $('#q'), slot = $('#verdict');
  const run = async () => {
    const q = input.value.trim(); if (!q) { input.focus(); return; }
    let stop = () => {}; let pending = true;
    const t = setTimeout(() => { if (pending) stop = renderLoadingState(slot, { label: '일지 자료를 불러오는 중이에요' }); }, 150);   // 느린 응답
    let site;
    try { site = await loadSite(); }
    catch (err) { renderErrorState(slot, err, { what: '일지 자료', onRetry: run }); return; }   // 오류 + 다시 시도
    finally { pending = false; clearTimeout(t); stop(); }
    const res = search(site, q);
    if (!res.length) {   // 빈 결과
      const head = norm(q).slice(0, 2);
      const close = head.length < 2 ? [] : Object.values(site.brands).filter((b) => norm(b.name).includes(head)).slice(0, 4).map((b) => ({ name: b.name, page: b.page || b.catPage }));
      renderEmptyState(slot, q, { site, close });
      return;
    }
    slot.innerHTML = `<ul class="results">${res.map(resultHTML).join('')}</ul>`;
    const u = new URL(location.href); u.searchParams.set('q', q); history.replaceState(null, '', u);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
  const q0 = new URLSearchParams(location.search).get('q');
  if (q0) { input.value = q0; run(); }
}
finder();

// ---------- compare box ----------
if ($('#cmpGrid')) comparePage();
async function comparePage() {
  const status = $('#cmpStatus'), grid = $('#cmpGrid');
  const params = new URLSearchParams(location.search);
  const shared = (params.get('b') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, MAX);
  const stop = renderLoadingState(status, { label: '비교할 브랜드 기록을 불러오는 중이에요' });   // 느린 응답
  let site;
  try { site = await loadSite(); }
  catch (e) { stop(); renderErrorState(status, e, { what: '비교 자료', onRetry: () => comparePage() }); return; }   // 오류 + 다시 시도
  stop(); status.innerHTML = '';
  const mine = load();
  const viewingShared = shared.length > 0;
  const keys = viewingShared ? shared : mine.map((x) => x.key);
  if (!keys.length) {   // 빈 결과
    grid.innerHTML = `<div class="state state-empty" data-state="empty"><p class="state-title">비교함이 비어 있어요</p><p class="state-msg">분야별 일지의 브랜드 기록에서 <b>＋ 비교</b>를 누르거나, 브랜드 이름을 눌러 <b>비교함에 담기</b>를 고르세요. 2~3개를 담으면 나란히 보여 드려요.</p><p class="state-act"><a class="act act-gr" href="${ROOT}#diary">이번 주 일기 보러 가기</a></p></div>`;
    return;
  }
  $('#cmpLead').innerHTML = viewingShared ? `공유받은 비교예요. GenRank.com ${esc(site.edition)} 주 기준으로 다시 그렸어요.` : `담은 브랜드 ${keys.length}개를 GenRank.com ${esc(site.edition)} 주 기준으로 나란히 봐요.`;
  const cols = keys.map((k) => ({ k, b: site.brands[k], saved: mine.find((x) => x.key === k) }));
  grid.style.setProperty('--n', String(cols.length));
  grid.innerHTML = cols.map(({ k, b, saved }) => {
    if (!b) return `<article class="cmp-col"><h2>${esc(saved?.name || k)}</h2><p class="muted small">이번 주 기록에 없어요. AI 답에서 빠졌거나 이름이 바뀌었어요.</p></article>`;
    const now = b.series.at(-1);
    const since = !viewingShared && saved && saved.week !== site.week && saved.n != null ? `<p class="since-b">담을 때(${md(saved.week)} 주) AI ${saved.n}곳 → 지금 ${now}곳</p>` : '';
    return `<article class="cmp-col" data-block="cmp-${esc(k)}">
      <p class="kicker">${esc(b.catShort)}</p>
      <h2><a href="${ROOT}${esc(b.page || b.catPage)}" data-brand="${esc(k)}">${esc(b.name)}</a></h2>
      <p class="cmp-badge t-${esc(b.label.tone)}">${esc(b.label.badge)}</p>
      <p class="hand">${esc(b.label.advice)}</p>
      ${stripHTML(b.series)}
      <dl class="cmp-dl">
        <div><dt>이번 주</dt><dd>AI <b>${now}</b>/6곳</dd></div>
        <div><dt>${b.series.length}주 범위</dt><dd>${Math.min(...b.series)}~${Math.max(...b.series)}곳</dd></div>
        <div><dt>리콜</dt><dd><span class="verdict v-${esc(b.safety.level)} sm">${esc(b.safety.badge)}</span></dd></div>
      </dl>
      ${since}
      <p class="cmp-links"><a href="${esc(b.gr)}" rel="noopener">GenRank 원문 ↗</a>${b.rec ? ` <a href="${esc(b.rec)}" rel="noopener">리콜 원문 ↗</a>` : ''}</p>
      ${viewingShared ? '' : `<button class="ghost cmp-rm" type="button" data-cmp="${esc(k)}" aria-pressed="true">빼기</button>`}
    </article>`;
  }).join('');
  // Which one stayed put longer? One plain sentence under the columns.
  const ok = cols.filter((x) => x.b);
  if (ok.length >= 2) {
    const steadiness = (b) => b.series.filter((n) => n >= 4).length * 10 - b.series.slice(1).reduce((a, n, i) => a + Math.abs(n - b.series[i]), 0);
    const best = ok.slice().sort((x, y) => steadiness(y.b) - steadiness(x.b))[0];
    grid.insertAdjacentHTML('afterend', `<p class="cmp-sum" id="cmpSum"><b>${esc(best.b.name)}</b> 쪽 추천이 ${best.b.series.length}주 동안 가장 덜 흔들렸어요. 흔들린 쪽은 GenRank 원문에서 AI가 왜 바꿨는지 확인해 보세요.</p>`);
  }
  syncButtons();
  const box = $('#cmpShare'); box.hidden = false;
  const link = $('#cmpLink');
  link.href = `${site.site}compare/?b=${keys.map(encodeURIComponent).join(',')}`;
  link.dataset.title = `육아템 비교: ${ok.map((x) => x.b.name).join(' vs ')} — AI 말 바뀜 일지`;
  if (viewingShared) {
    box.insertAdjacentHTML('beforeend', '<button class="ghost" type="button" id="cmpTake">이 비교를 내 비교함에 담기</button>');
    $('#cmpTake').onclick = () => { save(ok.map((x) => ({ key: x.k, name: x.b.name, n: x.b.series.at(-1), week: site.week, at: new Date().toISOString().slice(0, 10) }))); syncButtons(); toast('내 비교함에 담았어요'); };
  }
  // Removing from the box re-draws the page.
  grid.addEventListener('click', (e) => { if (e.target.closest('.cmp-rm')) setTimeout(() => location.reload(), 300); });
}

// ---------- AI 6명 단톡방 다시보기 (home picker + brand pages) ----------
const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** Reveal a prerendered chat bubble by bubble (all of it is already in the HTML; this only paces it). */
function playChat(el, ms = 260) {
  if (!el || el.dataset.played || reduce()) return;
  el.dataset.played = '1';
  const steps = $$('[data-step]', el);
  const skip = $('.chat-skip', el);
  steps.forEach((n) => n.classList.add('wait'));
  let i = 0, timer = null;
  const done = () => { clearTimeout(timer); steps.forEach((n) => n.classList.remove('wait')); if (skip) skip.hidden = true; };
  const tick = () => {
    if (i >= steps.length) { done(); return; }
    steps[i].classList.remove('wait');
    const log = $('.chat-log', el), cur = steps[i];
    if (log && log.contains(cur)) { const bottom = cur.offsetTop + cur.offsetHeight + 8 - log.clientHeight; if (bottom > log.scrollTop) log.scrollTop = bottom; }
    i++; timer = setTimeout(tick, steps[i - 1].classList.contains('cd') ? ms / 2 : ms);
  };
  if (skip) { skip.hidden = false; skip.onclick = done; }
  tick();
}
async function openChat(key, fallbackHref) {
  const slot = $('#chatSlot'); if (!slot) { location.href = fallbackHref; return; }
  for (const b of $$('.pex')) b.setAttribute('aria-pressed', String(b.dataset.chatKey === key));
  const stop = renderLoadingState(slot, { label: '단톡방 기록을 불러오는 중이에요' });   // 느린 응답
  let site;
  try { site = await loadSite(); }
  catch (e) { stop(); renderErrorState(slot, e, { what: '단톡방 기록', onRetry: () => openChat(key, fallbackHref) }); return; }   // 오류 + 다시 시도
  stop();
  const b = site.brands[key];
  if (!b || !b.sets) { location.href = fallbackHref; return; }
  const cat = site.cats.find((c) => c.code === b.cat);
  slot.innerHTML = chatHTML({
    name: b.name, sets: b.sets, models: site.models, weeks: cat.weeks, fc: b.fc, horizon: site.horizon || 4,
    links: { cmp: key, page: b.page ? ROOT + b.page : ROOT + b.catPage, gr: b.gr, grWeek: b.grWeek, edition: site.edition, method: `${ROOT}#facts` },
  });
  syncButtons();
  slot.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
  playChat($('[data-chat]', slot));
  const u = new URL(location.href); u.searchParams.set('b', key); u.searchParams.delete('q'); history.replaceState(null, '', u);
}
(() => {
  const chats = $$('[data-chat]'); if (!chats.length) return;
  const b0 = new URLSearchParams(location.search).get('b');
  if (b0 && $('#chatSlot')) { openChat(b0, location.href.split('?')[0]); return; }
  if (!('IntersectionObserver' in window) || reduce()) return;
  chats.forEach((c) => $$('[data-step]', c).forEach((n) => n.classList.add('wait')));
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); playChat(e.target); } }, { threshold: 0.25 });
  chats.forEach((c) => io.observe(c));
})();
