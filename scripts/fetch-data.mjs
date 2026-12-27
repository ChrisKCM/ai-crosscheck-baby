// Fetches a small weekly snapshot from the GenRank.com API into data/.
// Run on a server or in GitHub Actions only: the key never reaches the browser.
//   GENRANK_API_KEY=grk_... node scripts/fetch-data.mjs
// Budget: about 6 calls per category + 2 (models, runs) => ~50 calls for 8 categories,
// well under 100/day and 1,000/month. Uses If-None-Match so unchanged answers come back as 304.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const BASE = 'https://www.genrank.com/api/v2';
const KEY = process.env.GENRANK_API_KEY;
if (!KEY || !KEY.startsWith('grk_')) {
  console.error('GENRANK_API_KEY (grk_...) is not set. Nothing fetched; data/ left as it is.');
  process.exit(1);
}
const cfg = JSON.parse(await readFile(new URL('../config.json', import.meta.url)));
const LANG = cfg.language || 'ko';
const DATA = new URL('../data/', import.meta.url);
const etagFile = new URL('../data/.etags.json', import.meta.url);
const etags = existsSync(etagFile) ? JSON.parse(await readFile(etagFile)) : {};
const cacheFile = new URL('../data/.cache.json', import.meta.url);
const cache = existsSync(cacheFile) ? JSON.parse(await readFile(cacheFile)) : {};
let calls = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, params = {}) {
  const url = new URL(BASE + path);
  url.searchParams.set('language', LANG);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const id = url.pathname + url.search;
  for (let attempt = 0; attempt < 3; attempt++) {
    const headers = { Authorization: `Bearer ${KEY}` };
    if (etags[id] && cache[id]) headers['If-None-Match'] = etags[id];
    calls++;
    const res = await fetch(url, { headers });
    const left = res.headers.get('x-quota-remaining');
    if (res.status === 304) return cache[id];
    if (res.ok) {
      const body = await res.json();
      const tag = res.headers.get('etag');
      if (tag) { etags[id] = tag; cache[id] = body; }
      if (left !== null && Number(left) < 10) console.warn(`quota left today: ${left}`);
      await sleep(6500); // stay under 10 requests a minute
      return body;
    }
    const wait = Number(res.headers.get('retry-after') || 0);
    const err = await res.json().catch(() => ({}));
    if ((res.status === 429 && err.code === 'RATE_LIMITED') || res.status === 503) {
      console.warn(`${res.status} ${err.code} on ${id}, waiting ${wait}s`);
      await sleep((wait || 60) * 1000);
      continue;
    }
    throw new Error(`${res.status} ${err.code || ''} ${err.error || ''} on ${id}`);
  }
  throw new Error(`gave up on ${id}`);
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
    bundle.questions = await get(`/categories/${c.key}/questions`, { limit: 50 });
    await writeFile(f, JSON.stringify(bundle));
  }
  await writeFile(etagFile, JSON.stringify(etags)); await writeFile(cacheFile, JSON.stringify(cache));
  console.log(`questions: ${man.categories.length} categories (${calls} calls)`);
  process.exit(0);
}
const prevManifest = existsSync(new URL('../data/manifest.json', import.meta.url)) ? JSON.parse(await readFile(new URL('../data/manifest.json', import.meta.url))) : null;
if (ONLY.length) {
  const man = JSON.parse(await readFile(new URL('../data/manifest.json', import.meta.url)));
  await mkdir(new URL('categories/', DATA), { recursive: true });
  for (const key of ONLY) {
    if (key === 'models') { man.models = await get('/models'); man.runs = await get('/runs', { weeks: 2 }); continue; }
    const detail = await get(`/categories/${key}`);
    const rankings = await get(`/categories/${key}/rankings`, { limit: cfg.top });
    const matrix = await get(`/categories/${key}/matrix`, { limit: cfg.top });
    const history = await get(`/categories/${key}/history`, { weeks: cfg.history_weeks, top: cfg.top });
    const citations = await get(`/categories/${key}/citations`, { limit: cfg.citation_domains, urls: 1 });
    const questions = await get(`/categories/${key}/questions`, { limit: 50 });
    await writeFile(new URL(`categories/${key}.json`, DATA), JSON.stringify({ key, detail, rankings, matrix, history, citations, questions }));
    const entry = { key, name: detail.category.name_ko, week_start: rankings.week_start, brands: detail.category.brands };
    const i = man.categories.findIndex((c) => c.key === key);
    if (i >= 0) man.categories[i] = entry; else man.categories.push(entry);
  }
  man.generated_at = new Date().toISOString();
  man.week_start = man.categories.map((c) => c.week_start).sort()[0];
  await writeFile(new URL('manifest.json', DATA), JSON.stringify(man, null, 1));
  await writeFile(etagFile, JSON.stringify(etags)); await writeFile(cacheFile, JSON.stringify(cache));
  console.log(`partial: ${ONLY.join(', ')} (${calls} calls)`);
  process.exit(0);
}
const runsNow = await get('/runs', { weeks: 2 });
const latestDone = (runsNow.runs || []).filter((r) => r.status === 'completed').map((r) => r.week_start).sort().at(-1);
const haveWeek = prevManifest?.mock ? null : prevManifest?.categories?.[0]?.week_start;
if (!FORCE && latestDone && haveWeek && latestDone <= haveWeek) {
  console.log(`no new completed week (latest completed ${latestDone}, snapshot ${haveWeek}); nothing fetched`);
  process.exit(0);
}
console.log(`fetching week ${latestDone} (snapshot was ${haveWeek ?? 'none'})`);

const keys = new Set(cfg.seed_categories);
const details = {};
for (const key of cfg.seed_categories) {
  details[key] = await get(`/categories/${key}`);
}
if (cfg.discover_siblings) {
  const parent = details[cfg.seed_categories[0]]?.category?.parent_key;
  if (parent) {
    const p = await get(`/categories/${parent}`);
    for (const c of p.children || []) if (keys.size < cfg.max_categories && c.brands > 0) keys.add(c.key);
  }
}

await mkdir(new URL('categories/', DATA), { recursive: true });
const manifest = { generated_at: new Date().toISOString(), language: LANG, mock: false, week_start: latestDone, categories: [] };
for (const key of keys) {
  const detail = details[key] || (await get(`/categories/${key}`));
  const rankings = await get(`/categories/${key}/rankings`, { limit: cfg.top });
  const matrix = await get(`/categories/${key}/matrix`, { limit: cfg.top });
  const history = await get(`/categories/${key}/history`, { weeks: cfg.history_weeks, top: cfg.top });
  const citations = await get(`/categories/${key}/citations`, { limit: cfg.citation_domains, urls: 1 });
  const questions = await get(`/categories/${key}/questions`, { limit: 50 });
  const bundle = { key, detail, rankings, matrix, history, citations, questions };
  await writeFile(new URL(`categories/${key}.json`, DATA), JSON.stringify(bundle));
  manifest.categories.push({
    key, name: detail.category.name_ko, week_start: rankings.week_start, brands: detail.category.brands,
  });
}
manifest.models = await get('/models');
manifest.runs = runsNow;
await writeFile(new URL('manifest.json', DATA), JSON.stringify(manifest, null, 1));
await writeFile(etagFile, JSON.stringify(etags));
await writeFile(cacheFile, JSON.stringify(cache));
console.log(`done: ${manifest.categories.length} categories, ${calls} API calls`);
