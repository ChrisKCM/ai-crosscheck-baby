import assert from 'node:assert/strict';
import { agreement, shareCells, spread, moveOf, rankSeries, typeShares } from '../assets/calc.js';
const row = { cells: [{ model_id: 'a', trials: 10, mentions: 5 }, { model_id: 'b', trials: 10, mentions: 0 }] };
assert.deepEqual(agreement(row), { count: 1, of: 2 });
assert.equal(shareCells(row, [{ model_id: 'b', name: 'B' }, { model_id: 'a', name: 'A' }])[1].share, 0.5);
assert.equal(spread(row), 0.5);
assert.equal(moveOf({ rank: 2, previous_rank: 5 }).label, '▲3');
assert.equal(moveOf({ rank: 2, previous_rank: null }).kind, 'new');
assert.equal(moveOf({ rank: 4, previous_rank: 1 }).label, '▼3');
const h = { weeks: [{ week_start: 'w1' }, { week_start: 'w2' }], points: [{ week_start: 'w2', entity_id: 'x', rank: 1 }, { week_start: 'w1', entity_id: 'x', rank: 3 }] };
assert.deepEqual(rankSeries(h, 'x').map((p) => p.rank), [3, 1]);
const c = { answers: [{ answers: 10 }], types: [{ type: 'shopping', by_model: [{ responses: 3 }] }, { type: 'media', by_model: [{ responses: 1 }] }] };
assert.equal(typeShares(c)[0].type, 'shopping'); assert.equal(typeShares(c)[0].share, 0.75);
assert.deepEqual(agreement(undefined), { count: 0, of: 0 });
console.log('calc tests passed');

// "일부 AI만 말한 브랜드" rule: ≤ of-2 surfaces (4곳 이하 of 6).
import { isFew, isAll, fewMax, summarize } from '../assets/calc.js';
import { readFileSync, readdirSync } from 'node:fs';
assert.equal(fewMax(6), 4);
assert.equal(isFew({ count: 4, of: 6 }), true);
assert.equal(isFew({ count: 5, of: 6 }), false);
assert.equal(isFew({ count: 0, of: 0 }), false);
assert.equal(isAll({ count: 6, of: 6 }), true);
const cell = (k) => Array.from({ length: 6 }, (_, i) => ({ model_id: `m${i}`, trials: 10, mentions: i < k ? 2 : 0 }));
const rs = [{ id: 'a', rank: 1, previous_rank: 2 }, { id: 'b', rank: 2, previous_rank: 2 }, { id: 'c', rank: 3, previous_rank: 1 }, { id: 'd', rank: 4, previous_rank: null }];
const mr = { a: { cells: cell(6) }, b: { cells: cell(4) }, c: { cells: cell(3) }, d: { cells: cell(5) } };
const s = summarize(rs, mr);
assert.deepEqual(s.all.map((r) => r.id), ['a']);
assert.deepEqual(s.few.map((r) => r.id), ['c', 'b']); // fewest AIs first
assert.deepEqual(s.risers.map((r) => r.id), ['a']);

// Committed snapshot (week of 2026-12-20): per-category counts the summary card shows.
const expected = {
  'products-baby-care': [0, 3], 'products-baby-clothing': [9, 0], 'products-baby-diapering': [8, 1],
  'products-baby-feeding': [5, 2], 'products-baby-nursery': [3, 6], 'products-baby-safety': [3, 1],
  'products-baby-strollers': [6, 2], 'products-baby-toys': [6, 2],
};
const dir = new URL('../data/categories/', import.meta.url);
for (const f of readdirSync(dir)) {
  const d = JSON.parse(readFileSync(new URL(f, dir)));
  if (d.rankings?.week_start !== '2026-12-20') continue; // only pin the first real snapshot
  const mrow = Object.fromEntries(d.matrix.rows.map((r) => [r.id, r]));
  const got = summarize(d.rankings.rankings, mrow);
  const key = f.replace(/\.json$/, '');
  if (expected[key]) assert.deepEqual([got.all.length, got.few.length], expected[key], key);
}
console.log('threshold tests passed');
