// 육아템 AI 크로스체크 — progressive enhancement over the prerendered pages.
// Everything a visitor or a search engine needs is already in the HTML; this file adds the
// candidate list (this device only), the shareable list link and the "읽는 법" toggles.
// The browser never calls the GenRank.com API and never sees a key.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ROOT = document.body.dataset.root || '';
const LS = 'gr-crosscheck-list-v2';
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (iso) => { if (!iso) return ''; const [y, m, d] = String(iso).split('-'); return `${y}.${Number(m)}.${Number(d)}`; };

export async function getJSON(url, ms = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal, cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? '응답이 10초 넘게 없어요' : e.message);
  } finally { clearTimeout(timer); }
}

const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } };
const save = (l) => { try { localStorage.setItem(LS, JSON.stringify(l)); } catch { /* private mode: list lives for this page only */ } };

function syncButtons() {
  const l = load();
  const n = $('#navCount'); if (n) n.textContent = l.length;
  for (const b of $$('.pick')) {
    const slug = b.dataset.slug || b.closest('.item')?.dataset.slug;
    const on = l.some((x) => x.slug === slug);
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? '✓ 후보' : '＋ 후보';
  }
}

function toggle(b) {
  const src = b.dataset.slug ? b.dataset : b.closest('.item').dataset;
  const l = load();
  const i = l.findIndex((x) => x.slug === src.slug);
  if (i >= 0) l.splice(i, 1);
  else l.push({ slug: src.slug, id: src.id, name: src.name, cat: src.cat, rank: Number(src.rank), week: src.week, saved: new Date().toISOString().slice(0, 10) });
  save(l); syncButtons();
}

for (const b of $$('.pick')) b.addEventListener('click', () => toggle(b));
for (const t of $$('[data-toggle]')) {
  t.addEventListener('click', () => {
    const el = document.getElementById(t.dataset.toggle);
    el.hidden = !el.hidden; t.setAttribute('aria-expanded', String(!el.hidden));
  });
}
syncButtons();

// ---------- list page ----------
if ($('#listItems')) listPage();

async function listPage() {
  const status = $('#listStatus');
  const shared = (new URLSearchParams(location.search).get('p') || '').split(',').map((s) => s.trim()).filter(Boolean);
  let site;
  try { site = await getJSON(`${ROOT}data/site.json`); }
  catch (e) {
    status.innerHTML = `<div class="err">후보 정보를 불러오지 못했어요 (${esc(e.message)}). 네트워크를 확인한 뒤 <button type="button" id="retry">다시 시도</button></div>`;
    $('#retry').onclick = () => { status.innerHTML = '<div class="skel"></div>'; listPage(); };
    return;
  }
  // v1 lists (before 2026-12-27) stored only ids: map them to slugs.
  try {
    const v1 = JSON.parse(localStorage.getItem('gr-crosscheck-list-v1') || '[]');
    if (v1.length && !load().length) {
      const byId = Object.fromEntries(Object.entries(site.items).map(([slug, x]) => [x.id, slug]));
      save(v1.filter((x) => byId[x.id]).map((x) => ({ slug: byId[x.id], id: x.id, name: x.name, cat: x.cat, rank: x.rank, week: x.week, saved: x.week })));
      syncButtons();
    }
  } catch { /* ignore */ }

  const mine = load();
  const viewingShared = shared.length > 0;
  const entries = viewingShared ? shared.map((slug) => ({ slug })) : mine;
  status.innerHTML = '';
  $('#listLead').textContent = viewingShared
    ? `공유받은 후보 ${entries.length}개예요. 이번 주 순위와 리콜 기록을 함께 보여 드려요.`
    : '저장한 후보의 이번 주 순위와 리콜 기록이에요. 저장한 뒤 바뀐 점을 표시해요.';
  const ul = $('#listItems');
  if (!entries.length) {
    ul.innerHTML = `<li class="empty">아직 저장한 후보가 없어요. <a href="${ROOT}">카테고리를 골라</a> ＋ 후보를 눌러 보세요.</li>`;
    return;
  }
  ul.innerHTML = entries.map((e) => {
    const now = site.items[e.slug];
    if (!now) return `<li class="item"><div class="it-head"><span class="rk">–</span><div class="it-name"><b class="nm">${esc(e.name || e.slug)}</b><div class="it-sub">이번 주 상위 10개 밖이거나 이름이 바뀌었어요.</div></div></div></li>`;
    let moved = '';
    if (!viewingShared && e.rank) {
      const d = e.rank - now.rank;
      moved = e.week === site.week ? `저장할 때와 같은 주(${md(site.week)}) 자료예요.`
        : d > 0 ? `저장할 때 ${e.rank}위 → 지금 ${now.rank}위 <b class="up">▲${d}</b>` : d < 0 ? `저장할 때 ${e.rank}위 → 지금 ${now.rank}위 <b class="down">▼${-d}</b>` : `저장할 때와 같은 ${now.rank}위`;
      if (now.latest && e.saved && now.latest > e.saved) moved += ` · <b class="new">저장 뒤 새 리콜 기록 (${md(now.latest)})</b>`;
    }
    return `<li class="item" data-slug="${esc(e.slug)}" data-id="${esc(now.id)}" data-name="${esc(now.name)}" data-cat="${esc(now.cat)}" data-rank="${now.rank}" data-week="${esc(site.week)}">
      <div class="it-head"><span class="rk">${now.rank}</span><div class="it-name"><a class="nm" href="${ROOT}${now.page}">${esc(now.name)}</a>
      <div class="it-sub"><span>${esc(now.catName)}</span><span class="agree${now.agree <= now.of - 2 ? ' low' : ''}">AI ${now.agree}/${now.of}</span></div></div>
      <button class="pick" type="button">＋ 후보</button></div>
      ${moved ? `<p class="moved">${moved}</p>` : ''}
      <div class="safe ${now.safety.level}" style="display:flex;gap:8px;padding:7px 10px;align-items:flex-start;border-radius:10px"><span class="safe-badge">${esc(now.safety.badge)}</span><span>${esc(now.safety.plain)}</span></div>
      <div class="it-act"><a href="${esc(now.gr)}" rel="noopener">GenRank.com에서 보기 ↗</a><a href="${ROOT}${now.page}">리콜 기록 자세히</a></div>
    </li>`;
  }).join('');
  for (const b of $$('.pick', ul)) b.addEventListener('click', () => toggle(b));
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
