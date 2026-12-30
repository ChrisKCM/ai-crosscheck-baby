// 이 기록에서만 보이는 사실 — findings that a single week's ranking (or a count of changes) cannot show.
// Pure functions over buildDiary() output (scripts/diary.mjs); tested in scripts/test-calc.mjs.
//
// Unit: a "brand-week" = one brand in one category in one week, with the set of the 6 AIs that named it in at least one
// of the category's questions (GET /questions/{slug}/history → points[].mentioned). Every brand the AIs named in the
// 7-week window counts, including ones only one AI ever named.
//
//   survival(cats)   AI 합의 수 → 다음 달 생존: of brands named by c AIs in week i, the share still named by at least one
//                    AI in every one of the next 4 weeks (i ≤ last-4), and the share gone the very next week.
//   solo(cats)       혼자 추천: brand-weeks named by exactly 1 AI — which AI, and how often another AI joined next week.
//   churn(cats)      분야별 말 바뀜 비율: toggled cells / comparable cells (same question·AI·brand, two neighbouring weeks).
//   firstMovers(cats) 누가 먼저 말했나: brands that went from ≤1 AI to ≥3 AIs; which AIs were naming them before the rise.
//   forecast(table, c) the survival row a brand named by c AIs this week falls in (for the per-brand "다음 달 예보").

export const HORIZON = 4;           // weeks ahead for "다음 달에도 남을까"

const cnt = (b, i) => b.series[i] ?? 0;

/** @param {Array<{key:string, code:string, D:object}>} cats */
export function survival(cats, horizon = HORIZON) {
  const rows = Array.from({ length: 7 }, (_, c) => ({ c, n: 0, kept: 0, nNext: 0, goneNext: 0 }));
  for (const { D } of cats) {
    const W = D.weeks.length;
    for (const b of Object.values(D.brands)) {
      for (let i = 0; i < W - 1; i++) {
        const c = cnt(b, i); if (!c) continue;
        const r = rows[c];
        r.nNext++; if (cnt(b, i + 1) === 0) r.goneNext++;
        if (i + horizon < W) {
          r.n++;
          let ok = true;
          for (let j = i + 1; j <= i + horizon; j++) if (cnt(b, j) === 0) { ok = false; break; }
          if (ok) r.kept++;
        }
      }
    }
  }
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  const out = rows.slice(1).map((r) => ({ ...r, keptPct: pct(r.kept, r.n), goneNextPct: pct(r.goneNext, r.nNext) }));
  const sum = (f) => out.filter(f).reduce((a, r) => ({ n: a.n + r.n, kept: a.kept + r.kept, nNext: a.nNext + r.nNext, goneNext: a.goneNext + r.goneNext }), { n: 0, kept: 0, nNext: 0, goneNext: 0 });
  const one = sum((r) => r.c === 1), many = sum((r) => r.c >= 4);
  return {
    horizon, rows: out,
    one: { ...one, keptPct: pct(one.kept, one.n), goneNextPct: pct(one.goneNext, one.nNext) },
    many: { ...many, keptPct: pct(many.kept, many.n), goneNextPct: pct(many.goneNext, many.nNext) },
  };
}

/** Which survival row applies to a brand named by c AIs this week (5 and 6 are pooled: few brand-weeks each). */
export function forecast(table, c) {
  if (!c) return null;
  const rows = table.rows.filter((r) => (c >= 5 ? r.c >= 5 : r.c === c));
  const n = rows.reduce((a, r) => a + r.n, 0), kept = rows.reduce((a, r) => a + r.kept, 0);
  return { c, label: c >= 5 ? 'AI 5~6곳' : `AI ${c}곳`, n, kept, pct: n ? Math.round((kept / n) * 100) : null };
}

/** Brand-weeks named by exactly one AI: which AI, how often a second AI joined next week, how often it vanished. */
export function solo(cats, aiName = (m) => m) {
  const by = {};
  let total = 0;
  for (const { D } of cats) {
    const W = D.weeks.length;
    for (const b of Object.values(D.brands)) {
      for (let i = 0; i < W - 1; i++) {
        if (cnt(b, i) !== 1) continue;
        const m = D.models[b.sets[i][0]];
        const x = (by[m] ||= { model: m, name: aiName(m), n: 0, spread: 0, gone: 0 });
        x.n++; total++;
        if (cnt(b, i + 1) >= 2) x.spread++;
        if (cnt(b, i + 1) === 0) x.gone++;
      }
    }
  }
  const list = Object.values(by).map((x) => ({ ...x, share: Math.round((x.n / total) * 100), spreadPct: Math.round((x.spread / x.n) * 100), gonePct: Math.round((x.gone / x.n) * 100) }))
    .sort((a, b) => b.n - a.n);
  return { total, list };
}

/** Share of comparable answer cells that flipped, per category (from buildDiary's per-AI flip counts). */
export function churn(cats) {
  return cats.map((c) => {
    const t = c.D.flip.reduce((a, f) => a + f.toggles, 0), p = c.D.flip.reduce((a, f) => a + f.pairs, 0);
    return { key: c.key, code: c.code, name: c.short || c.name, toggles: t, pairs: p, pct: p ? Math.round((t / p) * 1000) / 10 : 0 };
  }).sort((a, b) => b.pct - a.pct);
}

/** Brands that rose from ≤1 AI to ≥3 AIs: which AIs were already naming them in the weeks before the rise. */
export function firstMovers(cats, aiName = (m) => m) {
  const early = {}, rises = [];
  for (const c of cats) {
    const { D } = c;
    for (const b of Object.values(D.brands)) {
      for (let i = 2; i < D.weeks.length; i++) {
        if (cnt(b, i) < 3 || Math.max(...b.series.slice(0, i)) > 1) continue;
        const before = new Set();
        for (let j = 0; j < i; j++) for (const mi of b.sets[j]) before.add(D.models[mi]);
        for (const m of before) early[m] = (early[m] || 0) + 1;
        rises.push({ cat: c.code, key: c.key, id: b.id, slug: b.slug, name: b.name, week: D.weeks[i], from: b.series[i - 1], to: b.series[i], early: [...before].map(aiName) });
        break;
      }
    }
  }
  const list = Object.entries(early).map(([m, n]) => ({ model: m, name: aiName(m), n })).sort((a, b) => b.n - a.n);
  return { rises, list };
}
