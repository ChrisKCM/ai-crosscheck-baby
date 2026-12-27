// Fetches a small weekly snapshot from the GenRank.com API into data/.
// The HTTP client (base URL, Bearer auth from env, retries, ETag, raw-response log) is src/genrank-api.mjs.
// Run on a server or in GitHub Actions only: the key never reaches the browser.
//   GENRANK_API_KEY=grk_... node scripts/fetch-data.mjs
// Budget: about 6 calls per category + 2 (models, runs) => ~50 calls for 8 categories,
// well under 100/day and 1,000/month. Uses If-None-Match so unchanged answers come back as 304.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createGenRankClient } from '../src/genrank-api.mjs';   // all GenRank.com API requests live there

const cfg = JSON.parse(await readFile(new URL('../config.json', import.meta.url)));
const LANG = cfg.language || 'ko';
let api;
try { api = createGenRankClient({ language: LANG }); }
catch (e) { console.error(e.message + ' Nothing fetched; data/ left as it is.'); process.exit(1); }
const DATA = new URL('../data/', import.meta.url);
const done = async (msg) => { await api.persist(); console.log(`${msg} (${api.calls} GenRank.com API calls, quota left today ${api.quotaLeft})`); process.exit(0); };
// One category = 6 requests: /categories/{key}, /rankings, /matrix, /history, /citations, /questions
async function fetchCategory(key, detail) {
  detail = detail || (await api.category(key));
  const rankings = await api.rankings(key, cfg.top);
  const matrix = await api.matrix(key, cfg.top);
  const history = await api.history(key, cfg.history_weeks, cfg.top);
  const citations = await api.citations(key, cfg.citation_domains);
  const questions = await api.questions(key, 50);
  const fetched_at = new Date().toISOString();
  await writeFile(new URL(`categories/${key}.json`, DATA), JSON.stringify({ key, fetched_at, detail, rankings, matrix, history, citations, questions }));
  return { key, name: detail.category.name_ko, week_start: rankings.week_start, brands: detail.category.brands, fetched_at };
}

// Read /runs first: only fetch when a newer week has finished measuring (saves the daily quota).
const FORCE = process.argv.includes('--force');
// --only=key1,key2 : fetch just these categories into the existing manifest (lets a short-lived shell
// split the ~42 calls into batches under the 10-requests-a-minute limit). '--only=models' refreshes /models.
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
// --questions : add only the question list of every category in the snapshot (8 calls). The full weekly
// fetch below includes it too. Question pages on GenRank.com are /ko-kr/q/{slug}.
if (process.argv.includes('--questions')) {
  const man = JSON.parse(await readFile(new URL('../data/manifest.json', import.meta.url)));
  for (const c of man.categories) {
    const f = new URL(`categories/${c.key}.json`, DATA);
    const bundle = JSON.parse(await readFile(f));
    bundle.questions = await api.questions(c.key, 50);
    await writeFile(f, JSON.stringify(bundle));
  }
  await done(`questions: ${man.categories.length} categories`);
}
const prevManifest = existsSync(new URL('../data/manifest.json', import.meta.url)) ? JSON.parse(await readFile(new URL('../data/manifest.json', import.meta.url))) : null;
if (ONLY.length) {
  const man = JSON.parse(await readFile(new URL('../data/manifest.json', import.meta.url)));
  await mkdir(new URL('categories/', DATA), { recursive: true });
  for (const key of ONLY) {
    if (key === 'models') { man.models = await api.models(); man.runs = await api.runs(2); continue; }
    const entry = await fetchCategory(key);
    const i = man.categories.findIndex((c) => c.key === key);
    if (i >= 0) man.categories[i] = entry; else man.categories.push(entry);
  }
  man.generated_at = new Date().toISOString();
  man.week_start = man.categories.map((c) => c.week_start).sort()[0];
  await writeFile(new URL('manifest.json', DATA), JSON.stringify(man, null, 1));
  await done(`partial: ${ONLY.join(', ')}`);
}
const runsNow = await api.runs(2);
const latestDone = (runsNow.runs || []).filter((r) => r.status === 'completed').map((r) => r.week_start).sort().at(-1);
const haveWeek = prevManifest?.mock ? null : prevManifest?.categories?.[0]?.week_start;
if (!FORCE && latestDone && haveWeek && latestDone <= haveWeek) {
  await done(`no new completed week (latest completed ${latestDone}, snapshot ${haveWeek}); nothing else fetched`);
}
console.log(`fetching week ${latestDone} (snapshot was ${haveWeek ?? 'none'})`);

const keys = new Set(cfg.seed_categories);
const details = {};
for (const key of cfg.seed_categories) {
  details[key] = await api.category(key);
}
if (cfg.discover_siblings) {
  const parent = details[cfg.seed_categories[0]]?.category?.parent_key;
  if (parent) {
    const p = await api.category(parent);
    for (const c of p.children || []) if (keys.size < cfg.max_categories && c.brands > 0) keys.add(c.key);
  }
}

await mkdir(new URL('categories/', DATA), { recursive: true });
const manifest = { generated_at: new Date().toISOString(), language: LANG, mock: false, week_start: latestDone, categories: [] };
for (const key of keys) manifest.categories.push(await fetchCategory(key, details[key]));
manifest.models = await api.models();
manifest.runs = runsNow;
await writeFile(new URL('manifest.json', DATA), JSON.stringify(manifest, null, 1));
await done(`done: ${manifest.categories.length} categories`);
