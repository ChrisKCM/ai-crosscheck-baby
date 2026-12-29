// Fetches a small weekly snapshot from the GenRank.com API into data/.
// The HTTP client (base URL, Bearer auth from env, retries, ETag, raw-response log) is src/genrank-api.mjs.
// Run on a server or in GitHub Actions only: the key never reaches the browser.
//   GENRANK_API_KEY=grk_... node scripts/fetch-data.mjs
// Budget: about 6 calls per category + ~11 diary calls + 2 (models, runs) => ~140 calls for 8 categories in a new week.
// The key used here allows 1,000 a day and 10,000 a month (X-Quota-* headers); paced to X-RateLimit-Limit. Uses If-None-Match so unchanged answers come back as 304.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createGenRankClient } from '../src/genrank-api.mjs';   // all GenRank.com API requests live there

const cfg = JSON.parse(await readFile(new URL('../config.json', import.meta.url)));
const LANG = cfg.language || 'ko';
let api;
try { api = createGenRankClient({ language: LANG }); }
catch (e) { console.error(e.message + ' Nothing fetched; data/ left as it is.'); process.exit(1); }
const DATA = new URL('../data/', import.meta.url);
// API status log (빈 결과 · 오류): one line per category, written to data/api-status.json and printed in the build log.
// build.mjs reads it into site.health, and assets/states.js renderStaleNotice() tells visitors which categories
// are shown from the previous week.
const apiStatus = { at: new Date().toISOString(), categories: {} };
const writeStatus = async () => writeFile(new URL('api-status.json', DATA), JSON.stringify(apiStatus, null, 1));
/** Fetch one category; on an empty answer or an API error keep the previous snapshot entry and log why. */
async function fetchCategorySafe(key, detail, prevEntry) {
  try {
    const entry = await fetchCategory(key, detail);
    apiStatus.categories[key] = { status: 'ok', week_start: entry.week_start };
    return entry;
  } catch (e) {
    const status = e.empty ? 'empty' : 'error';
    const kept = !!prevEntry && existsSync(new URL(`categories/${key}.json`, DATA));
    apiStatus.categories[key] = { status, message: e.message, kept_previous: kept, kept_week: kept ? prevEntry.week_start : null };
    console.warn(`[GenRank.com API] ${status.toUpperCase()} ${key}: ${e.message} -> ${kept ? `kept previous snapshot (week ${prevEntry.week_start})` : 'no previous snapshot; category left out of this build'}`);
    return kept ? prevEntry : null;
  }
}
const done = async (msg) => { await api.persist(); await writeStatus(); console.log(`${msg} (${api.calls} GenRank.com API calls, quota left today ${api.quotaLeft})`); process.exit(0); };
// One category = 6 requests (+ one /questions/{slug}/history per question for the diary, ~11): /categories/{key}, /rankings, /matrix, /history, /citations, /questions
async function fetchCategory(key, detail) {
  detail = detail || (await api.category(key));
  const rankings = await api.rankings(key, cfg.top);
  // 빈 결과: GenRank.com answered 200 but ranked no brand for this week → do not overwrite the last good file.
  if (!Array.isArray(rankings?.rankings) || rankings.rankings.length === 0) {
    throw Object.assign(new Error(`EMPTY: GET /categories/${key}/rankings returned 0 brands for week ${rankings?.week_start ?? '?'}`), { empty: true });
  }
  const matrix = await api.matrix(key, cfg.top);
  const history = await api.history(key, cfg.history_weeks, cfg.top);
  const citations = await api.citations(key, cfg.citation_domains);
  const questions = await api.questions(key, 50);
  const fetched_at = new Date().toISOString();
  await writeFile(new URL(`categories/${key}.json`, DATA), JSON.stringify({ key, fetched_at, detail, rankings, matrix, history, citations, questions }));
  return { key, name: detail.category.name_ko, week_start: rankings.week_start, brands: detail.category.brands, fetched_at };
}

// AI 말 바뀜 일지 (diary): GET /questions/{slug}/history for every question of a category. Each answer lists, per week
// and per AI surface, whether each of the question's top 10 brands was named. Saved verbatim to
// data/raw/questions__{slug}__history.json (src/genrank-api.mjs); scripts/diary.mjs turns them into week-to-week changes.
async function fetchDiary(key) {
  const f = new URL(`categories/${key}.json`, DATA);
  if (!existsSync(f)) return 0;
  const bundle = JSON.parse(await readFile(f));
  const slugs = (bundle.questions?.questions || []).filter((q) => q.status !== 'retired').map((q) => q.slug);
  let ok = 0;
  for (const slug of slugs) {
    try { await api.questionHistory(slug, cfg.diary_weeks || 26); ok++; }
    catch (e) { console.warn(`[GenRank.com API] ERROR diary ${key} ${slug}: ${e.message} -> kept previous data/raw file if any`); }
  }
  apiStatus.categories[key] = { ...(apiStatus.categories[key] || {}), diary_questions: slugs.length, diary_ok: ok };
  return ok;
}
// --diary[=key1,key2] : fetch only the diary histories (one call per question, ~11 per category).
const DIARY_ARG = process.argv.find((a) => a.startsWith('--diary'));
if (DIARY_ARG) {
  const man = JSON.parse(await readFile(new URL('../data/manifest.json', import.meta.url)));
  const st = new URL('api-status.json', DATA);
  if (existsSync(st)) Object.assign(apiStatus.categories, JSON.parse(await readFile(st)).categories || {});
  const want = DIARY_ARG.includes('=') ? DIARY_ARG.split('=')[1].split(',') : man.categories.map((c) => c.key);
  let n = 0;
  for (const key of want) n += await fetchDiary(key);
  await done(`diary: ${n} question histories for ${want.join(', ')}`);
}

// --new-week : one GET /runs call; prints NEW_WEEK <week> or NO_NEW_WEEK and exits. Lets a short-lived shell
// (120 s per command) decide, then fetch in batches with --only=key1,key2 (each ~30 calls ≈ 70 s at 30/min).
if (process.argv.includes('--new-week')) {
  const man = existsSync(new URL('../data/manifest.json', import.meta.url)) ? JSON.parse(await readFile(new URL('../data/manifest.json', import.meta.url))) : null;
  const r = await api.runs(2);
  const latest = (r.runs || []).filter((x) => x.status === 'completed').map((x) => x.week_start).sort().at(-1);
  const have = man?.categories?.[0]?.week_start;
  await api.persist();
  console.log(latest && (!have || latest > have) ? `NEW_WEEK ${latest} (snapshot ${have})` : `NO_NEW_WEEK (latest completed ${latest}, snapshot ${have})`);
  process.exit(0);
}

// Read /runs first: only fetch when a newer week has finished measuring (saves the daily quota).
const FORCE = process.argv.includes('--force');
// --only=key1,key2 : fetch just these categories (and their diary histories) into the existing manifest, so a
// short-lived shell can split a new week into batches. '--only=models' refreshes /models and /runs.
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
    const i = man.categories.findIndex((c) => c.key === key);
    const entry = await fetchCategorySafe(key, undefined, man.categories[i]);
    if (!entry) continue;
    if (i >= 0) man.categories[i] = entry; else man.categories.push(entry);
    await fetchDiary(key);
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
  try { details[key] = await api.category(key); }
  catch (e) { console.warn(`[GenRank.com API] ERROR ${key}: ${e.message} -> retried inside fetchCategorySafe`); }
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
for (const key of keys) {
  const prevEntry = prevManifest?.categories?.find((c) => c.key === key);
  const entry = await fetchCategorySafe(key, details[key], prevEntry);
  if (entry) manifest.categories.push(entry);
  if (entry) await fetchDiary(key);
}
// 오류: every category failed or came back empty → keep the whole previous manifest instead of publishing nothing.
if (!Object.values(apiStatus.categories).some((s) => s.status === 'ok')) {
  await writeStatus();
  console.error('[GenRank.com API] no category came back with data; data/manifest.json left as it was (pages keep last week).');
  process.exit(1);
}
manifest.models = await api.models();
manifest.runs = runsNow;
await writeFile(new URL('manifest.json', DATA), JSON.stringify(manifest, null, 1));
await done(`done: ${manifest.categories.length} categories`);
