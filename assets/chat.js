// AI 6명 단톡방 다시보기 + 다음 달 예보 — shared by scripts/build.mjs (prerendered brand pages and the home example)
// and assets/app.js (the home picker). Pure: no DOM, no fetch. Tested in scripts/test-calc.mjs.
//
// A parent about to buy picks one brand. The 7 weeks of GenRank.com answers for it are replayed as a group chat of
// the 6 AIs: the first week every AI that named the brand says so; after that an AI only "speaks" when it changed its
// mind (put the brand in, or took it out), and a quiet week is one grey line. It ends with who never changed their
// mind and a "다음 달 예보": of all brands that this week were named by as many AIs as this one, the share that
// stayed in the AIs' answers for each of the next 4 weeks (scripts/findings.mjs survival()).

export const AI_TAG = { 'ChatGPT': 'GPT', '네이버 AI 브리핑': 'N브', 'Claude': 'Cl', 'Gemini': 'Ge', '구글 AI 개요': 'G개', '네이버 AI탭': 'N탭' };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (iso) => { const [, m, d] = String(iso).split('-'); return `${Number(m)}월 ${Number(d)}일`; };
const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b; };

/**
 * @param {number[][]} sets   per week (oldest → newest), indices of the AIs that named the brand
 * @param {string[]} models   AI names in index order
 * @param {string[]} weeks    week_start dates, same length as sets
 * @returns {{steps:Array, never:string[], flips:Array<{ai:string,n:number}>, steadyAIs:string[], silentAIs:string[]}}
 */
export function chatSteps(sets, models, weeks) {
  const steps = [];
  const flipN = models.map(() => 0);
  weeks.forEach((w, i) => {
    steps.push({ kind: 'day', week: w });
    const now = new Set(sets[i] || []);
    if (i === 0) {
      if (!now.size) steps.push({ kind: 'quiet', week: w, n: 0 });
      for (const mi of [...now].sort((a, b) => a - b)) steps.push({ kind: 'say', ai: models[mi], mi, week: w });
      return;
    }
    const before = new Set(sets[i - 1] || []);
    const ins = [...now].filter((mi) => !before.has(mi)).sort((a, b) => a - b);
    const outs = [...before].filter((mi) => !now.has(mi)).sort((a, b) => a - b);
    const ever = new Set(sets.slice(0, i).flat());
    for (const mi of outs) { flipN[mi]++; steps.push({ kind: 'out', ai: models[mi], mi, week: w, n: now.size }); }
    for (const mi of ins) { flipN[mi]++; steps.push({ kind: 'in', ai: models[mi], mi, week: w, first: !ever.has(mi), n: now.size }); }
    if (!ins.length && !outs.length) steps.push({ kind: 'quiet', week: w, n: now.size });
  });
  // Merge runs of quiet weeks (same number of AIs, nobody changed) into one divider + one line.
  for (let i = 0; i + 3 < steps.length; ) {
    const [d1, q1, d2, q2] = steps.slice(i, i + 4);
    if (d1.kind === 'day' && q1.kind === 'quiet' && d2.kind === 'day' && q2.kind === 'quiet' && q1.n === q2.n && i > 0) {
      d1.to = d2.week; q1.weeks = (q1.weeks || 1) + (q2.weeks || 1); steps.splice(i + 2, 2);
    } else i += 1;
  }
  const all = models.map((_, mi) => mi);
  const steadyAIs = all.filter((mi) => sets.every((s) => s.includes(mi))).map((mi) => models[mi]);
  const silentAIs = all.filter((mi) => sets.every((s) => !s.includes(mi))).map((mi) => models[mi]);
  const flips = all.map((mi) => ({ ai: models[mi], n: flipN[mi] })).filter((f) => f.n).sort((a, b) => b.n - a.n);
  return { steps, steadyAIs, silentAIs, flips };
}

/** The forecast sentence: of brands named by as many AIs as this one this week, how many stayed 4 more weeks. */
export function forecastLine(fc, horizon = 4) {
  if (!fc || fc.pct == null) return { tone: 'warn', head: '이번 주엔 AI가 아무도 말하지 않았어요', text: '지금은 AI 추천이 없는 브랜드예요. 다른 근거로 고르세요.' };
  const tone = fc.pct >= 90 ? 'ok' : fc.pct >= 70 ? 'info' : 'warn';
  const head = fc.pct >= 90 ? '다음 달에도 AI 추천이 남을 가능성이 높아요' : fc.pct >= 70 ? '다음 달엔 빠질 수도 있어요' : '다음 달엔 빠질 가능성이 커요';
  return { tone, head, text: `이번 주 ${fc.label}이 추천한 브랜드 ${fc.n}개 중 ${fc.kept}개(${fc.pct}%)가 그 뒤 ${horizon}주 내내 AI 답에 계속 나왔어요.` };
}

const bubbleText = (s) => {
  if (s.kind === 'say') return '이거 추천해요.';
  if (s.kind === 'in') return s.first ? '저도 이번 주부터 추천해요.' : '다시 추천 목록에 넣었어요.';
  if (s.kind === 'out') return '이번 주엔 뺐어요.';
  return '';
};

/**
 * Chat HTML. `animate` adds data-step indexes so app.js can reveal it bubble by bubble; without JS everything shows.
 * @param {object} p  { name, sets, models, weeks, fc, horizon, links:{gr, grWeek, page, cmp}, rel, compact }
 */
export function chatHTML({ name, sets, models, weeks, fc, horizon = 4, links = {}, compact = false }) {
  const { steps, steadyAIs, silentAIs, flips } = chatSteps(sets, models, weeks);
  const f = forecastLine(fc, horizon);
  let k = 0;
  const li = steps.map((s) => {
    const i = k++;
    if (s.kind === 'day') return `<li class="cd" data-step="${i}"><span>${md(s.week)}${s.to ? `~${md(s.to)}` : ''} 주</span></li>`;
    if (s.kind === 'quiet') return `<li class="cq" data-step="${i}">${s.weeks > 1 ? `${s.weeks}주 내내 ` : ''}${s.n ? `AI ${s.n}곳 그대로, 아무도 말을 안 바꿨어요` : '아무도 이 브랜드를 말하지 않았어요'}</li>`;
    return `<li class="cb cb-${s.kind}" data-step="${i}"><span class="av av-${s.mi}" aria-hidden="true">${esc(AI_TAG[s.ai] || s.ai.slice(0, 2))}</span><span class="cm"><b>${esc(s.ai)}</b><span class="tx">${esc(bubbleText(s))}</span></span></li>`;
  }).join('');
  const who = [];
  if (steadyAIs.length) who.push(`<b>${steadyAIs.map(esc).join(', ')}</b>${josa(steadyAIs.at(-1), '은', '는')} ${weeks.length}주 동안 한 번도 말을 안 바꾸고 계속 추천했어요.`);
  if (flips.length) who.push(`가장 자주 바꾼 AI: <b>${esc(flips[0].ai)}</b>(${flips[0].n}번).`);
  if (silentAIs.length) who.push(`${silentAIs.map(esc).join(', ')}${josa(silentAIs.at(-1), '은', '는')} ${weeks.length}주 내내 말하지 않았어요.`);
  return `<div class="chat${compact ? ' chat-c' : ''}" data-chat>
  <p class="chat-h"><span class="chat-room">AI 6명 단톡방 · <b>${esc(name)}</b></span><button class="chat-skip" type="button" hidden>결과 바로 보기</button></p>
  <ol class="chat-log" aria-label="${esc(name)}: AI 6곳이 ${weeks.length}주 동안 한 말">${li}</ol>
  <div class="chat-end t-${f.tone}" data-step="${k}">
    <p class="fc-k">다음 달 예보</p>
    <p class="fc-h">${esc(f.head)}</p>
    <p class="fc-t">${esc(f.text)}</p>
    ${who.length ? `<p class="fc-who">${who.join(' ')}</p>` : ''}
    <p class="fc-a">${links.cmp ? `<button class="act act-cmp" type="button" data-cmp="${esc(links.cmp)}" aria-pressed="false">＋ 비교함에 담기</button>` : ''}${links.page ? `<a class="act" href="${esc(links.page)}">이 브랜드 일지 →</a>` : ''}${links.gr ? `<a class="act act-gr" href="${esc(links.gr)}" rel="noopener">AI 답변 원문 (GenRank) ↗</a>` : ''}</p>
    ${links.grWeek ? `<p class="stamps"><a class="stamp" href="${esc(links.grWeek)}" rel="noopener">측정 GenRank.com ${esc(links.edition || '')} 주 ↗</a>${links.method ? ` <a class="stamp" href="${esc(links.method)}">예보 계산 방법</a>` : ''}</p>` : ''}
  </div>
</div>`;
}
