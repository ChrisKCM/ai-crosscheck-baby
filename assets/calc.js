// Pure functions over GenRank.com API v2 response shapes. Tested in scripts/test-calc.mjs.

/** How many surfaces mentioned the entity at least once in the matrix window. */
export function agreement(matrixRow) {
  const cells = matrixRow?.cells || [];
  return { count: cells.filter((c) => c.mentions > 0).length, of: cells.length };
}

/** Mention share per surface, in the order of matrix.surfaces. */
export function shareCells(matrixRow, surfaces) {
  const byId = Object.fromEntries((matrixRow?.cells || []).map((c) => [c.model_id, c]));
  return surfaces.map((s) => {
    const c = byId[s.model_id] || { trials: 0, mentions: 0 };
    return { name: s.name, trials: c.trials, mentions: c.mentions, share: c.trials ? c.mentions / c.trials : 0 };
  });
}

/** Difference between the surface that mentions it most and least (0..1). */
export function spread(matrixRow) {
  const s = (matrixRow?.cells || []).filter((c) => c.trials > 0).map((c) => c.mentions / c.trials);
  return s.length ? Math.max(...s) - Math.min(...s) : 0;
}

/** Rank movement against previous_rank. */
export function moveOf(r) {
  if (r.previous_rank == null) return { kind: 'new', label: 'NEW' };
  const d = r.previous_rank - r.rank;
  if (d > 0) return { kind: 'up', label: `▲${d}` };
  if (d < 0) return { kind: 'down', label: `▼${-d}` };
  return { kind: 'same', label: '–' };
}

/** Rank per kept week for one entity, oldest first. */
export function rankSeries(history, id) {
  const order = (history?.weeks || []).map((w) => w.week_start);
  return (history?.points || []).filter((p) => p.entity_id === id)
    .sort((a, b) => order.indexOf(a.week_start) - order.indexOf(b.week_start));
}

/** Share of answers citing each source type, summed over surfaces (responses / answers). */
export function typeShares(citations) {
  const totalAnswers = (citations?.answers || []).reduce((a, x) => a + (x.answers || 0), 0);
  const raw = (citations?.types || []).map((t) => ({ type: t.type, responses: t.by_model.reduce((a, b) => a + b.responses, 0) }));
  const sum = raw.reduce((a, t) => a + t.responses, 0) || 1;
  return raw.map((t) => ({ ...t, share: t.responses / sum, ofAnswers: totalAnswers ? t.responses / totalAnswers : 0 }))
    .sort((a, b) => b.share - a.share);
}

/**
 * "일부 AI만 말하는 브랜드": named by at most (of - 2) surfaces, i.e. at least two AIs never
 * named it in the window (4곳 이하 of 6). With the real 2026-12-20 data no top-10 brand is
 * below ●3/6, so a "1~2곳" or "3곳 이하" rule left the card at 0 in most categories.
 */
export const FEW_MISSING = 2;
export const fewMax = (of) => Math.max(0, of - FEW_MISSING);
export function isFew(a) { return a.of > 0 && a.count <= fewMax(a.of); }
export function isAll(a) { return a.of > 0 && a.count === a.of; }

/** Counts for the summary card plus the brands behind them (in rank order). */
export function summarize(rows, mrow) {
  const withA = (rows || []).filter((r) => mrow[r.id]).map((r) => ({ r, a: agreement(mrow[r.id]) }));
  const all = withA.filter((x) => isAll(x.a)).map((x) => x.r);
  const few = withA.filter((x) => isFew(x.a)).sort((x, y) => x.a.count - y.a.count || x.r.rank - y.r.rank).map((x) => x.r);
  const risers = (rows || []).filter((r) => moveOf(r).kind === 'up');
  return { all, few, risers };
}
