// 육아템 AI 크로스체크 — reads the weekly snapshot in data/ (built by scripts/fetch-data.mjs).
// The browser never calls the API and never sees a key.
import { agreement, shareCells, moveOf, rankSeries, typeShares, spread } from './calc.js';

const $ = (s) => document.querySelector(s);
const TYPE_KO = { portal: '포털', social: 'SNS', community: '커뮤니티', directory: '리뷰·플레이스', shopping: '쇼핑몰', media: '언론', reference: '백과·자료', public: '공공기관', other: '기타' };
const TYPE_COLOR = { portal: '#5b8def', social: '#c06bd6', community: '#e98a5b', directory: '#e3b341', shopping: '#d9534f', media: '#2f7d6b', reference: '#6c757d', public: '#20a4b8', other: '#b9b2a6' };
const LS = 'gr-crosscheck-list-v1';
let manifest, current;

const status = (html) => { $('#status').innerHTML = html; };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function getJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

function showError(msg, retry) {
  status(`<div class="err">데이터를 불러오지 못했어요 (${esc(msg)}). 네트워크를 확인한 뒤 <button id="retry">다시 시도</button></div>`);
  $('#retry').onclick = retry;
}

async function boot() {
  status('<div class="skel"></div><div class="skel"></div>');
  try {
    manifest = await getJSON('data/manifest.json');
  } catch (e) { return showError(e.message, boot); }
  $('#mockBanner').hidden = !manifest.mock;
  if (!manifest.categories?.length) { status('<p class="empty">아직 수집된 카테고리가 없어요. 이번 주 측정이 끝나면 채워집니다.</p>'); return; }
  const nav = $('#cats'); nav.innerHTML = '';
  for (const c of manifest.categories) {
    const b = document.createElement('button');
    b.textContent = c.name; b.dataset.key = c.key; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => openCategory(c.key);
    nav.append(b);
  }
  const want = new URLSearchParams(location.search).get('c');
  openCategory(manifest.categories.some((c) => c.key === want) ? want : manifest.categories[0].key);
  renderList();
}

async function openCategory(key) {
  for (const b of document.querySelectorAll('#cats button')) b.setAttribute('aria-pressed', String(b.dataset.key === key));
  history.replaceState(null, '', `?c=${encodeURIComponent(key)}`);
  status('<div class="skel"></div><div class="skel"></div><div class="skel"></div>');
  try { current = await getJSON(`data/categories/${encodeURIComponent(key)}.json`); }
  catch (e) { return showError(e.message, () => openCategory(key)); }
  status('');
  render(current);
}

function render(d) {
  const { rankings, matrix, history: hist, citations } = d;
  const rows = rankings?.rankings || [];
  $('#agreeCard').hidden = $('#summary').hidden = false;
  $('#weekLine').textContent = `측정 주: ${rankings.week_start} 시작 주 (KST 일요일 기준) · 합의도는 ${matrix.window.from_week}~${matrix.window.to_week} 4주 합계 · 방법론 ${rankings.methodology_version}`;
  if (!rows.length) {
    $('#rows').innerHTML = '<li class="empty">이번 주 이 카테고리에는 순위가 아직 없어요.</li>';
    $('#summary').hidden = true; $('#srcCard').hidden = true; return;
  }
  const surfaces = matrix.surfaces || [];
  const mrow = Object.fromEntries((matrix.rows || []).map((r) => [r.id, r]));
  const all = rows.filter((r) => mrow[r.id] && agreement(mrow[r.id]).count === surfaces.length).length;
  const few = rows.filter((r) => mrow[r.id] && agreement(mrow[r.id]).count <= 2).length;
  const risers = rows.filter((r) => moveOf(r).kind === 'up').length;
  $('#summary').innerHTML = `
    <div class="stat"><b>${all}개</b><span>AI ${surfaces.length}곳 모두 언급한 브랜드</span></div>
    <div class="stat"><b>${few}개</b><span>1~2곳만 언급한 브랜드 (교차 확인 필요)</span></div>
    <div class="stat"><b>${risers}개</b><span>지난주보다 순위 오른 브랜드</span></div>
    <p class="oneline">${oneLine(rows, mrow, surfaces.length)}</p>`;

  $('#legend').innerHTML = surfaces.map((s, i) => `<span><i style="background:hsl(${160 - i * 22} 45% 42%)"></i>${i + 1}. ${esc(s.name)}</span>`).join('');
  const list = loadList();
  const ol = $('#rows'); ol.innerHTML = '';
  for (const r of rows) {
    const li = $('#rowTpl').content.firstElementChild.cloneNode(true);
    const mv = moveOf(r);
    li.querySelector('.n').textContent = r.rank;
    const mvEl = li.querySelector('.mv'); mvEl.className = `mv ${mv.kind}`; mvEl.textContent = mv.label;
    li.querySelector('.nm').textContent = r.name;
    const m = mrow[r.id];
    if (m) {
      const a = agreement(m);
      const ag = li.querySelector('.agree'); ag.textContent = `●${a.count}/${surfaces.length}`; ag.title = `${surfaces.length}곳 중 ${a.count}곳이 4주 동안 한 번 이상 언급`;
      if (a.count <= 2) ag.classList.add('low');
      if (spread(m) >= 0.45 && a.count > 2) li.querySelector('.flag').textContent = 'AI마다 의견 갈림';
      const cells = li.querySelector('.cells');
      for (const [i, c] of shareCells(m, surfaces).entries()) {
        const div = document.createElement('div'); div.className = 'cell';
        div.style.background = c.share > 0 ? `hsl(${160 - i * 22} 45% ${92 - c.share * 52}%)` : '#efeae2';
        div.title = `${c.name}: ${c.trials}번 답 중 ${c.mentions}번 언급 (${Math.round(c.share * 100)}%)`;
        div.setAttribute('aria-label', div.title);
        cells.append(div);
      }
    } else {
      li.querySelector('.agree').textContent = '합의도 자료 없음';
    }
    const series = rankSeries(hist, r.id);
    if (series.length > 1) {
      const max = Math.max(10, ...series.map((p) => p.rank));
      const pts = series.map((p, i) => `${(i / (series.length - 1)) * 60 + 2},${2 + ((p.rank - 1) / (max - 1)) * 20}`);
      li.querySelector('.spark').innerHTML = `<path d="M${pts.join(' L')}"/><title>최근 ${series.length}주 순위: ${series.map((p) => p.rank).join('→')}</title>`;
    }
    const btn = li.querySelector('.add');
    const saved = list.find((x) => x.id === r.id);
    if (saved) { btn.classList.add('on'); btn.textContent = '✓ 저장됨'; }
    btn.onclick = () => toggleSave(d, r);
    ol.append(li);
  }
  renderSources(citations);
}

function renderSources(c) {
  const card = $('#srcCard');
  if (!c || !c.week_start || !c.types?.length) { card.hidden = true; return; }
  card.hidden = false;
  const shares = typeShares(c).filter((t) => t.share > 0);
  $('#types').innerHTML = shares.map((t) => `<div style="width:${(t.share * 100).toFixed(1)}%;background:${TYPE_COLOR[t.type]}" title="${TYPE_KO[t.type]} ${Math.round(t.share * 100)}%"></div>`).join('');
  $('#types').insertAdjacentHTML('afterend', '');
  let lg = card.querySelector('.tlegend'); if (!lg) { lg = document.createElement('div'); lg.className = 'tlegend'; $('#types').after(lg); }
  lg.innerHTML = shares.map((t) => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${TYPE_COLOR[t.type]};margin-right:4px"></i>${TYPE_KO[t.type]} ${Math.round(t.share * 100)}%</span>`).join('');
  const top = shares[0];
  const tip = top?.type === 'shopping' ? '쇼핑몰 페이지 인용이 가장 많아요. 실사용 후기는 커뮤니티나 지인에게 한 번 더 확인해 보세요.'
    : top?.type === 'community' ? '커뮤니티 글 인용이 가장 많아요. 개인 경험담이 많으니 안전 인증 정보는 공식 자료로 확인하세요.'
    : '여러 종류의 출처가 섞여 있어요.';
  $('#domains').innerHTML = `<li class="tip">${tip}</li>` + (c.domains || []).slice(0, 6).map((d) =>
    `<li><span>${esc(d.domain)} <span class="pill">${TYPE_KO[d.type] || '기타'}</span></span><span>답변 ${d.responses}건 · AI ${d.models}곳</span></li>`).join('');
}

function oneLine(rows, mrow, n) {
  const agreed = rows.filter((r) => mrow[r.id] && agreement(mrow[r.id]).count === n).slice(0, 3).map((r) => esc(r.name));
  const lone = rows.find((r) => mrow[r.id] && agreement(mrow[r.id]).count === 1);
  let t = agreed.length ? `이번 주 AI ${n}곳이 모두 말한 브랜드: <b>${agreed.join(', ')}</b>.` : `이번 주에는 AI ${n}곳이 모두 말한 브랜드가 없어요. 답이 많이 갈리는 카테고리예요.`;
  if (lone) t += ` <b>${esc(lone.name)}</b>처럼 한 곳에서만 나온 브랜드는 다른 경로로도 확인해 보세요.`;
  return t;
}

const loadList = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } };
const saveList = (l) => localStorage.setItem(LS, JSON.stringify(l));
function toggleSave(d, r) {
  const l = loadList(); const i = l.findIndex((x) => x.id === r.id);
  if (i >= 0) l.splice(i, 1);
  else l.push({ id: r.id, name: r.name, cat: d.key, catName: d.detail?.category?.name_ko || d.key, rank: r.rank, week: d.rankings.week_start });
  saveList(l); render(current); renderList();
}
async function renderList() {
  const l = loadList(); $('#listCount').textContent = l.length;
  const ul = $('#list');
  if (!l.length) { ul.innerHTML = '<li class="empty">아직 저장한 브랜드가 없어요.</li>'; return; }
  const latest = {};
  for (const key of new Set(l.map((x) => x.cat))) {
    try { latest[key] = (await getJSON(`data/categories/${encodeURIComponent(key)}.json`)).rankings; } catch { /* keep saved rank */ }
  }
  ul.innerHTML = '';
  for (const x of l) {
    const now = latest[x.cat]?.rankings.find((r) => r.id === x.id);
    let note = `저장할 때 ${x.rank}위 (${x.week} 주)`;
    if (now && latest[x.cat].week_start !== x.week) {
      const diff = x.rank - now.rank;
      note += diff > 0 ? ` → 지금 ${now.rank}위, ${diff}계단 상승` : diff < 0 ? ` → 지금 ${now.rank}위, ${-diff}계단 하락` : ' → 지금도 같은 순위';
    } else if (!now && latest[x.cat]) note += ' → 이번 주 상위권 밖';
    const li = document.createElement('li');
    li.innerHTML = `<div><b>${esc(x.name)}</b><div class="meta">${esc(x.catName)} · ${esc(note)}</div></div><button>빼기</button>`;
    li.querySelector('button').onclick = () => { saveList(loadList().filter((y) => y.id !== x.id)); renderList(); if (current) render(current); };
    ul.append(li);
  }
}

$('#helpBtn').onclick = (e) => { const h = $('#help'); h.hidden = !h.hidden; e.currentTarget.setAttribute('aria-expanded', String(!h.hidden)); };
boot();
