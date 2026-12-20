// Builds EXAMPLE data in the exact response shapes of GenRank.com API v2 (docs: /api/v2/docs.md),
// so the site can be developed and reviewed before a key is issued.
// Brand names are placeholders ("예시 브랜드 A"), numbers are random. manifest.mock = true makes the
// site show a clear "예시 데이터" banner. Replace with `node scripts/fetch-data.mjs` once a key exists.
import { writeFile, mkdir } from 'node:fs/promises';

let s = 20261221;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const DATA = new URL('../data/', import.meta.url);
await mkdir(new URL('categories/', DATA), { recursive: true });

const surfaces = [
  ['mock/chatgpt', 'ChatGPT', 0.2], ['mock/naver-briefing', '네이버 AI 브리핑', 0.2],
  ['mock/naver-aitab', '네이버 AI탭', 0.15], ['mock/claude', 'Claude', 0.15],
  ['mock/gemini', 'Gemini', 0.15], ['mock/google-aio', '구글 AI 개요', 0.15],
].map(([model_id, name, weight]) => ({ model_id, name, weight, role: 'scored' }));

const cats = [
  ['products-baby-nursery', '유아 가구 및 아기침대'],
  ['products-baby-safety', '베이비 모니터 및 안전용품'],
  ['products-baby-clothing', '유아동 의류'],
  ['products-baby-care', '베이비 스킨케어 및 목욕용품'],
];
const weeks = ['2026-10-25', '2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13'];
const week = weeks.at(-1), prev = weeks.at(-2);
const meta = { generated_at: new Date().toISOString(), mock: true };
const letters = 'ABCDEFGHIJ';
const types = ['portal', 'social', 'community', 'directory', 'shopping', 'media', 'reference', 'public', 'other'];
const manifest = { generated_at: meta.generated_at, language: 'ko', mock: true, categories: [] };

for (const [ci, [key, name]] of cats.entries()) {
  const cat = { key, name_ko: name, name_en: key, level: 3, geo_mode: 'country' };
  const ents = [...letters].map((L, i) => ({
    id: `mock_${ci}_${L}`, slug: `mock-${ci}-${L.toLowerCase()}`, name: `예시 브랜드 ${L}`,
    base: 100 / (i + 1.3) + rnd() * 6,
  }));
  const points = [];
  for (const w of weeks) {
    const sc = ents.map((e) => ({ e, score: Math.max(1, e.base + (rnd() - 0.5) * 14) })).sort((a, b) => b.score - a.score);
    sc.forEach((x, r) => points.push({ week_start: w, entity_id: x.e.id, rank: r + 1, score: +x.score.toFixed(2) }));
  }
  const at = (w) => points.filter((p) => p.week_start === w).sort((a, b) => a.rank - b.rank);
  const cur = at(week), before = at(prev);
  const byId = Object.fromEntries(ents.map((e) => [e.id, e]));
  const rankings = {
    meta, category: cat, week_start: week, previous_week: prev, methodology_version: '4.2.0', total: ents.length, offset: 0,
    rankings: cur.map((p) => ({ id: p.entity_id, slug: byId[p.entity_id].slug, name: byId[p.entity_id].name, rank: p.rank, score: p.score,
      previous_rank: before.find((b) => b.entity_id === p.entity_id)?.rank ?? null })),
  };
  const trials = surfaces.map(() => 60 + Math.floor(rnd() * 40));
  const matrix = {
    meta, category: cat, window: { from_week: weeks.at(-4), to_week: week }, surfaces,
    rows: cur.map((p, i) => {
      const cells = surfaces.map((sf, j) => {
        const skip = rnd() < 0.08 * i; // lower ranks are missed by more surfaces
        const m = skip ? 0 : Math.floor(trials[j] * Math.max(0, 0.9 - i * 0.09 + (rnd() - 0.5) * 0.45));
        return { model_id: sf.model_id, trials: trials[j], mentions: Math.min(trials[j], m) };
      });
      return { id: p.entity_id, slug: byId[p.entity_id].slug, name: byId[p.entity_id].name, rank: p.rank, pinned: false, cells,
        total: { trials: cells.reduce((a, c) => a + c.trials, 0), mentions: cells.reduce((a, c) => a + c.mentions, 0) } };
    }),
  };
  const history = {
    meta, category: cat, weeks: weeks.map((w) => ({ week_start: w, methodology_version: '4.2.0' })),
    entities: cur.map((p) => ({ id: p.entity_id, slug: byId[p.entity_id].slug, name: byId[p.entity_id].name, current_rank: p.rank })),
    points,
  };
  const answers = surfaces.map((sf, j) => ({ model_id: sf.model_id, asked: trials[j] / 4 | 0, answers: (trials[j] / 4 | 0) - 1, cited_answers: (trials[j] / 5) | 0 }));
  const citations = {
    meta, category: cat, week_start: week, weeks: [week, prev], answers,
    types: types.map((t) => ({ type: t, by_model: answers.map((a) => ({ model_id: a.model_id, responses: Math.floor(a.answers * rnd() * (t === 'shopping' || t === 'community' ? 0.8 : 0.35)), questions: 3, answers: a.answers })) })),
    domains: Array.from({ length: 6 }, (_, i) => {
      const t = ['shopping', 'community', 'portal', 'media', 'directory', 'reference'][i];
      const by_model = answers.map((a) => ({ model_id: a.model_id, responses: Math.floor(a.answers * rnd() * 0.5), questions: 3, answers: a.answers }));
      return { domain: `example-${t}-${i + 1}.test`, type: t, responses: by_model.reduce((x, b) => x + b.responses, 0), questions: 4,
        models: by_model.filter((b) => b.responses).length, by_model, urls: [] };
    }),
  };
  const detail = { meta, category: { ...cat, parent_key: 'products-baby', questions: 12, regional_questions: 0, brands: ents.length,
    leaders: cur.slice(0, 3).map((p) => ({ id: p.entity_id, slug: byId[p.entity_id].slug, name: byId[p.entity_id].name, score: p.score })) },
    ancestors: [], children: [], rollup: { weeks_measured: weeks.length, latest_week: week, methodology_version: '4.2.0' } };
  await writeFile(new URL(`categories/${key}.json`, DATA), JSON.stringify({ key, detail, rankings, matrix, history, citations }));
  manifest.categories.push({ key, name, week_start: week, brands: ents.length });
}
manifest.models = { meta, models: surfaces.map((x) => ({ ...x, provider: 'example', effective_from: '2026-10-18', web_search: true, collection: 'api' })), retired: [] };
manifest.runs = { meta, runs: [{ id: 'mock', week_start: week, scope: 'national', language: 'ko', status: 'completed', questions_total: 6530, questions_completed: 6530 }] };
await writeFile(new URL('manifest.json', DATA), JSON.stringify(manifest, null, 1));
console.log('mock data written (EXAMPLE ONLY)');
