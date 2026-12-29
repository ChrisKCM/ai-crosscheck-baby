// 화면 상태 처리 — 빈 결과 · 느린 응답 · 오류 · 오래된 자료.
// Every screen state that is not "here is your result" is drawn by one of the functions below, so the visitor is
// always told what happened and what to do next. Used by assets/app.js (home search, the brand bottom sheet and the 비교함 page).
//
//   renderLoadingState(slot, opts)   느린 응답: skeleton at once, a "불러오는 중" line after 600 ms, a "느린 연결" line after 4 s
//   renderEmptyState(slot, q, opts)  빈 결과: no brand/category matched → why, close names, the 8 category links, 소비자24
//   renderErrorState(slot, err, opts) 오류: fetch failed / timed out / offline / broken data → plain reason + 다시 시도 button
//   renderStaleNotice(site, opts)    오래된 자료: the weekly data is older than STALE_DAYS or a category came back empty
//   classifyError(err)               maps an Error from getJSON() to one of: offline | timeout | http | data | unknown
//
// The browser never calls the GenRank.com API; these states cover loading data/site.json, the weekly snapshot built
// from saved GenRank.com API responses (src/genrank-api.mjs). The API client's own empty/error handling is in
// scripts/fetch-data.mjs and is logged to data/api-status.json.

export const STALE_DAYS = 14;          // GenRank.com measures weekly; two missed Mondays = tell the visitor
export const SLOW_MS = 600;            // after this the skeleton gets a text line
export const VERY_SLOW_MS = 4000;      // after this we say the connection is slow and what still works
const CONSUMER24 = 'https://www.consumer.go.kr/user/ftc/consumer/recallInfo/621/selectRecallInfoInternalList.do';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const root = () => document.body?.dataset.root || '';

/** Error kinds the screen tells apart. getJSON() in app.js sets err.kind; anything else is classified here. */
export function classifyError(err) {
  if (err?.kind) return err.kind;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  const m = String(err?.message || '');
  if (/10초|timeout|abort/i.test(m)) return 'timeout';
  if (/HTTP \d+/.test(m)) return 'http';
  if (/JSON|Unexpected token|비어/.test(m)) return 'data';
  return 'unknown';
}

const ERROR_TEXT = {
  offline: ['인터넷에 연결되어 있지 않아요.', '와이파이나 데이터가 켜져 있는지 확인한 뒤 다시 시도해 주세요.'],
  timeout: ['응답이 10초 넘게 오지 않았어요.', '연결이 느린 것 같아요. 잠시 뒤 다시 시도해 주세요.'],
  http: ['일지 자료 파일을 받지 못했어요.', '사이트를 새로 배포하는 중일 수 있어요. 1분쯤 뒤 다시 시도해 주세요.'],
  data: ['일지 자료가 비어 있거나 깨져 있어요.', '이번 주 자료를 다시 만드는 중일 수 있어요. 분야별 일지 페이지는 지난 빌드 자료로 열려요.'],
  unknown: ['일지 자료를 불러오지 못했어요.', '잠시 뒤 다시 시도해 주세요.'],
};

/**
 * 느린 응답. Shows a skeleton immediately (no blank box), then a status line, then a slow-connection line that points
 * to what works without the data file (the prerendered category pages). Returns stop() — call it when the data arrives.
 */
export function renderLoadingState(slot, { label = '일지 자료를 불러오는 중이에요' } = {}) {
  if (!slot) return () => {};
  slot.setAttribute('aria-busy', 'true');
  slot.innerHTML = `<div class="state state-loading" data-state="loading" role="status">
  <div class="skel" aria-hidden="true"></div><div class="skel skel-short" aria-hidden="true"></div>
  <p class="state-msg" hidden></p>
</div>`;
  const msg = slot.querySelector('.state-msg');
  const t1 = setTimeout(() => { msg.hidden = false; msg.innerHTML = `<span class="spinner" aria-hidden="true"></span>${esc(label)}…`; }, SLOW_MS);
  const t2 = setTimeout(() => {
    msg.innerHTML = `<span class="spinner" aria-hidden="true"></span>연결이 느려요. 조금만 더 기다리거나, 아래 <a href="${root()}#diary">이번 주 일기</a>를 먼저 보세요.`;
  }, VERY_SLOW_MS);
  return () => { clearTimeout(t1); clearTimeout(t2); slot.removeAttribute('aria-busy'); };
}

/**
 * 빈 결과. The search matched no brand and no category. Says what that means (not in this week's AI top 10 —
 * says nothing about recalls), offers close names when there are any, links all 8 category checklists and 소비자24.
 */
export function renderEmptyState(slot, q, { site = null, close = [] } = {}) {
  if (!slot) return;
  const cats = site?.cats || [];
  slot.innerHTML = `<div class="state state-empty" data-state="empty" role="status">
  <p class="state-title">「${esc(q)}」은(는) 이번 주 AI 일지에 없어요</p>
  <p class="state-msg">최근 몇 주 동안 AI 2곳 이상이 같은 주에 말한 적이 없다는 뜻이고, 품질·리콜과는 상관없어요. 철자를 바꾸거나 품목 이름(예: 카시트, 젖병)으로 다시 찾아보세요.</p>
  ${close.length ? `<p class="state-sub">비슷한 이름</p><p class="finder-try">${close.map((x) => `<a class="try" href="${root()}${esc(x.page)}" data-q="${esc(x.name)}">${esc(x.name)}</a>`).join('')}</p>` : ''}
  ${cats.length ? `<p class="state-sub">분야별 일지로 보기</p><p class="finder-try">${cats.map((c) => `<a class="try" href="${root()}${esc(c.page)}">${esc(c.short)}</a>`).join('')}</p>` : ''}
  <p class="state-act"><a class="act act-rec" href="${CONSUMER24}" rel="noopener">소비자24에서 「${esc(q)}」 리콜 찾기 ↗</a></p>
</div>`;
}

/**
 * 오류. data/site.json could not be loaded or is unusable. Plain reason by kind + a 다시 시도 button that calls onRetry.
 * The prerendered pages still work, so the message also says where to go meanwhile.
 */
export function renderErrorState(slot, err, { onRetry = null, what = '일지 자료' } = {}) {
  if (!slot) return;
  const kind = classifyError(err);
  const [title, hint] = ERROR_TEXT[kind] || ERROR_TEXT.unknown;
  slot.removeAttribute('aria-busy');
  slot.innerHTML = `<div class="state state-error" data-state="error" data-kind="${esc(kind)}" role="alert">
  <p class="state-title">${esc(title.replace('일지 자료', what))}</p>
  <p class="state-msg">${esc(hint)} <span class="muted small">(${esc(err?.message || kind)})</span></p>
  <p class="state-act">${onRetry ? '<button type="button" class="primary state-retry">다시 시도</button>' : ''}<a class="act" href="${root()}#diary">이번 주 일기 보기</a></p>
</div>`;
  const b = slot.querySelector('.state-retry');
  if (b && onRetry) b.addEventListener('click', () => onRetry(), { once: true });
}

/** Whole days between the GenRank.com week start in the data and now. */
export function dataAgeDays(site, now = Date.now()) {
  const t = Date.parse(`${site?.week || ''}T00:00:00+09:00`);
  return Number.isFinite(t) ? Math.floor((now - t) / 864e5) : null;
}

/**
 * 오래된 자료 / 빠진 자료. Shown above the content when the weekly refresh has not run for STALE_DAYS, when the data
 * has no week at all, or when some category came back empty from GenRank.com this week (site.health from build.mjs).
 * The rest of the page keeps working with the last good snapshot; the notice says so.
 */
export function renderStaleNotice(site, { into = document.getElementById('dataState') } = {}) {
  if (!into || !site) return null;
  const age = dataAgeDays(site);
  const empty = site.health?.emptyCats || [];
  const lines = [];
  if (age === null) lines.push('이번 주 측정 주 정보가 없어 지난 빌드 자료를 보여 드려요.');
  else if (age > STALE_DAYS) lines.push(`GenRank.com ${esc(site.edition)} 주 자료예요. ${age}일 동안 새 측정이 반영되지 않아, AI 답이 지금과 다를 수 있어요.`);
  const kept = empty.filter((c) => c.kept), gone = empty.filter((c) => !c.kept);
  if (kept.length) lines.push(`이번 주 GenRank.com 응답이 비어 있거나 실패한 카테고리(${kept.map((c) => esc(c.name)).join(', ')})는 지난 주 자료로 보여 드려요.`);
  if (gone.length) lines.push(`${gone.map((c) => esc(c.name)).join(', ')} 카테고리는 이번 주 측정 자료가 없어 잠시 뺐어요.`);
  if (!lines.length) { into.hidden = true; into.innerHTML = ''; return null; }
  into.hidden = false;
  into.innerHTML = `<div class="state state-stale" data-state="stale" role="status"><b>자료 안내</b> ${lines.join(' ')} <a href="https://github.com/ChrisKCM/ai-crosscheck-baby/blob/main/data/refresh-log.json" rel="noopener">갱신 기록</a></div>`;
  return into.firstElementChild;
}
