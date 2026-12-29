// AI 말 바뀜 일지 — turns GenRank.com per-AI weekly answers into a diary of changes. Pure functions; tested in
// scripts/test-calc.mjs.
//
// Input, per category: the questions GenRank.com asks every week (GET /categories/{key}/questions) and, for each
// question, GET /questions/{slug}/history: for every week and every AI surface, whether each of the question's top 10
// brands was named in that AI's answer (points[] = { week_start, entity_id, model_id, mentioned, rank }).
//
// What a parent sees:
//   - entries: one diary page per week (newest first): how many times the 6 AIs put a brand in or took one out,
//     brands that newly appeared / vanished / jumped, and "swaps" — "○○ AI가 「질문」 답에서 △△를 빼고 □□를 넣었어요".
//   - brands: for each brand, how many of the 6 AIs named it in each week (any question of the category), and a
//     stability read: steady (n weeks running, 4+ AIs) = 믿을 만한 신호, wobbly/new/gone/falling = 한 번 더 확인.
//   - flip: which AI changed its answers most often in this category (toggles / comparable brand-question pairs).
// A brand "named by an AI in a week" = named in that AI's answer to at least one of the category's questions that week.

export const STEADY_MIN_AIS = 4;     // "AI 4곳 이상" = more than half of the 6
export const STEADY_MIN_WEEKS = 4;   // 4 weeks running before we call it steady
export const JUMP = 3;               // a week-to-week swing of 3+ AIs is "크게 바뀜"
export const MAX_WEEKS = 8;          // diary window

export const AI_SHORT = {
  'openai/gpt-6-luna': 'ChatGPT', 'serpapi/naver-ai-overview': '네이버 AI 브리핑', 'anthropic/claude-haiku-5.5': 'Claude',
  'google/gemini-3.5-flash-lite': 'Gemini', 'serpapi/google-ai-overview': '구글 AI 개요', 'serpapi/naver-ai-mode': '네이버 AI탭',
};
export const aiShort = (m) => AI_SHORT[m.model_id || m] || (m.name || String(m)).replace(/ \d.*$/, '');

/**
 * @param {object} p
 * @param {Array<{model_id:string,name:string}>} p.surfaces  the current 6 AI surfaces (GET /categories/{key}/matrix → surfaces)
 * @param {Array<{slug:string,text:string}>} p.questions     the category's active questions
 * @param {Record<string, object>} p.histories               slug → GET /questions/{slug}/history response
 * @param {Array<{week_start:string,methodology_version:string}>} [p.methodWeeks] GET /categories/{key}/history → weeks
 * @param {Record<string, number>} [p.rankOf]                entity id → this week's category rank (top 10), for ordering
 */
export function buildDiary({ surfaces, questions, histories, methodWeeks = [], rankOf = {} }) {
  const models = surfaces.map((s) => s.model_id);
  const mIdx = Object.fromEntries(models.map((m, i) => [m, i]));
  const ent = {};                                // id → { id, slug, name }
  const qText = Object.fromEntries(questions.map((q) => [q.slug, q.text]));
  // S[q][w][m] = Set of entity ids named;  T[q][w][m] = Set of tracked ids (an answer exists for that AI that week)
  const S = {}, T = {};
  const weekModels = {};                         // week → Set(model) with any answer
  for (const q of questions) {
    const h = histories[q.slug];
    if (!h?.points?.length) continue;
    for (const e of h.entities || []) if (!ent[e.id]) ent[e.id] = { id: e.id, slug: e.slug, name: e.name };
    S[q.slug] = {}; T[q.slug] = {};
    for (const p of h.points) {
      if (!(p.model_id in mIdx)) continue;       // retired surfaces (e.g. Bing Copilot, Google AI Mode) are not in the diary
      const s = (S[q.slug][p.week_start] ||= models.map(() => new Set()));
      const t = (T[q.slug][p.week_start] ||= models.map(() => new Set()));
      t[mIdx[p.model_id]].add(p.entity_id);
      if (p.mentioned) s[mIdx[p.model_id]].add(p.entity_id);
      (weekModels[p.week_start] ||= new Set()).add(p.model_id);
    }
  }
  // Diary window: the latest run of weeks in which all current AIs answered (so every week compares like with like).
  const allWeeks = Object.keys(weekModels).sort();
  const full = allWeeks.filter((w) => weekModels[w].size === models.length);
  let weeks = [];
  for (let i = full.length - 1; i >= 0; i--) {
    weeks.unshift(full[i]);
    const prevIdx = allWeeks.indexOf(full[i]) - 1;
    if (prevIdx < 0 || allWeeks[prevIdx] !== full[i - 1]) break;   // stop at a gap
  }
  weeks = weeks.slice(-MAX_WEEKS);
  const method = Object.fromEntries(methodWeeks.map((w) => [w.week_start, w.methodology_version]));

  // Category level: B[w][m] = Set of brands named by AI m in week w (any question).
  const B = Object.fromEntries(weeks.map((w) => [w, models.map(() => new Set())]));
  const weight = {};                             // entity id → total mentions in the window (for ordering)
  for (const q of Object.keys(S)) for (const w of weeks) {
    const s = S[q][w]; if (!s) continue;
    s.forEach((set, mi) => set.forEach((id) => { B[w][mi].add(id); weight[id] = (weight[id] || 0) + 1; }));
  }
  const imp = (id) => (rankOf[id] ? 1000 - rankOf[id] * 10 : 0) + (weight[id] || 0);
  const byImp = (a, b) => imp(b) - imp(a);

  const brands = {};
  for (const id of Object.keys(weight)) {
    const sets = weeks.map((w) => models.map((_, mi) => B[w][mi].has(id)).flatMap((on, mi) => (on ? [mi] : [])));
    const series = sets.map((s) => s.length);
    brands[id] = { ...ent[id], series, sets, total: weight[id], rank: rankOf[id] || null, label: stability(series) };
  }

  // Week-to-week diary entries (newest first).
  const flipT = models.map(() => 0), flipN = models.map(() => 0);
  const entries = [];
  for (let i = 1; i < weeks.length; i++) {
    const w0 = weeks[i - 1], w1 = weeks[i];
    let adds = 0, drops = 0;
    const perModel = models.map(() => ({ added: new Set(), dropped: new Set() }));
    const swaps = [];
    for (const q of Object.keys(S)) {
      const a = S[q][w0], b = S[q][w1], ta = T[q][w0], tb = T[q][w1];
      if (!a || !b) continue;
      models.forEach((m, mi) => {
        const out = [], inn = [];
        for (const id of ta[mi]) {
          if (!tb[mi].has(id)) continue;           // only brands GenRank.com tracked in both weeks for this AI
          flipN[mi]++;
          const was = a[mi].has(id), now = b[mi].has(id);
          if (was === now) continue;
          flipT[mi]++;
          if (was) { out.push(id); drops++; perModel[mi].dropped.add(id); } else { inn.push(id); adds++; perModel[mi].added.add(id); }
        }
        if (out.length && inn.length) swaps.push({ model: m, q, out: out.sort(byImp), in: inn.sort(byImp), score: [...out, ...inn].reduce((s, id) => s + imp(id), 0) });
      });
    }
    // Pick up to 3 swaps: different AIs and questions first, the most important brands first.
    swaps.sort((x, y) => y.score - x.score);
    const picked = [], usedM = new Set(), usedQ = new Set();
    for (const s of swaps) { if (picked.length < 3 && !usedM.has(s.model) && !usedQ.has(s.q)) { picked.push(s); usedM.add(s.model); usedQ.add(s.q); } }
    for (const s of swaps) { if (picked.length < 3 && !picked.includes(s)) picked.push(s); }
    // Brand events at category level.
    const events = [];
    for (const id of Object.keys(brands)) {
      const c0 = brands[id].series[i - 1], c1 = brands[id].series[i];
      if (c0 === 0 && c1 >= 2) events.push({ type: 'new', id, from: c0, to: c1 });
      else if (c0 >= 2 && c1 === 0) events.push({ type: 'gone', id, from: c0, to: c1 });
      else if (Math.abs(c1 - c0) >= JUMP) events.push({ type: c1 > c0 ? 'up' : 'down', id, from: c0, to: c1 });
    }
    events.sort((x, y) => Math.abs(y.to - y.from) - Math.abs(x.to - x.from) || byImp(x.id, y.id));
    entries.unshift({
      week: w1, prev: w0, adds, drops, toggles: adds + drops,
      method: method[w1] && method[w0] && method[w1].split('.')[0] !== method[w0].split('.')[0] ? method[w1] : null,
      perModel: perModel.map((p, mi) => ({ model: models[mi], added: [...p.added].sort(byImp), dropped: [...p.dropped].sort(byImp) })),
      swaps: picked.map(({ score, ...s }) => ({ ...s, qText: qText[s.q] || s.q })),
      events: events.slice(0, 6), eventsTotal: events.length,
    });
  }
  const flip = models.map((m, mi) => ({ model: m, toggles: flipT[mi], pairs: flipN[mi], rate: flipN[mi] ? flipT[mi] / flipN[mi] : 0 }))
    .sort((a, b) => b.rate - a.rate);
  const list = Object.values(brands).sort((a, b) => byImp(a.id, b.id));
  return {
    models, weeks, method, brands, entries, flip,
    steady: list.filter((b) => b.label.kind === 'steady').map((b) => b.id),
    wobbly: list.filter((b) => b.label.kind === 'wobbly').map((b) => b.id),
    order: list.map((b) => b.id),
  };
}

/** Stability read of one brand's weekly AI count (oldest → newest). kind: steady|gone|new|wobbly|rising|falling|mixed|quiet */
export function stability(series) {
  const n = series.length, now = series[n - 1] ?? 0;
  let run = 0;
  for (let i = n - 1; i >= 0 && series[i] >= STEADY_MIN_AIS; i--) run++;
  const jumps = series.slice(1).map((c, i) => Math.abs(c - series[i]));
  const maxJump = Math.max(0, ...jumps);
  const first = series.findIndex((c) => c > 0);
  const minRun = run ? Math.min(...series.slice(n - run)) : 0;
  const ago = n >= 4 ? series[n - 4] : series[0];
  if (run >= STEADY_MIN_WEEKS) {
    const all = minRun === 6;
    return { kind: 'steady', run, tone: 'ok', badge: `${run}주째 그대로`, text: `${run}주 연속 AI ${all ? '6곳 모두' : `${minRun}곳 이상`}가 추천했어요.`, advice: '믿을 만한 신호' };
  }
  if (now === 0 && Math.max(...series) >= 2) return { kind: 'gone', run, tone: 'warn', badge: '이번 주 빠짐', text: `지난주 AI ${series[n - 2]}곳이 말했는데 이번 주엔 아무도 말하지 않았어요.`, advice: '한 번 더 확인' };
  if (first >= n - 2 && now >= 2) return { kind: 'new', run, tone: 'warn', badge: '새 얼굴', text: `${n - first}주 전부터 AI 답에 나오기 시작했어요 (이번 주 ${now}곳).`, advice: '아직 지켜볼 때' };
  if (maxJump >= JUMP) return { kind: 'wobbly', run, tone: 'warn', badge: '매주 바뀜', text: `한 주 사이에 추천한 AI 수가 ${maxJump}곳까지 오르내렸어요.`, advice: '한 번 더 확인' };
  if (now - ago >= 2) return { kind: 'rising', run, tone: 'info', badge: '요즘 늘어남', text: `3주 전 AI ${ago}곳 → 이번 주 ${now}곳.`, advice: '흐름 보는 중' };
  if (ago - now >= 2) return { kind: 'falling', run, tone: 'warn', badge: '요즘 줄어듦', text: `3주 전 AI ${ago}곳 → 이번 주 ${now}곳.`, advice: '한 번 더 확인' };
  if (Math.max(...series) <= 1) return { kind: 'quiet', run, tone: 'info', badge: '가끔 나옴', text: `AI 1곳 정도가 가끔 말해요.`, advice: '참고만' };
  return { kind: 'mixed', run, tone: 'info', badge: '조금씩 바뀜', text: `추천한 AI 수가 주마다 ${Math.min(...series)}~${Math.max(...series)}곳 사이에서 움직였어요.`, advice: '보통' };
}
