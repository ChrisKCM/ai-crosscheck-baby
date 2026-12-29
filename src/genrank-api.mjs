// GenRank.com API v2 client — every GenRank.com number on this site comes through this file.
//
//   Base URL : https://www.genrank.com/api/v2          (docs: https://www.genrank.com/api/v2/docs.md)
//   Auth     : Authorization: Bearer <GENRANK_API_KEY>  (read from the environment only; never in the repo or the browser)
//   Callers  : scripts/fetch-data.mjs (weekly snapshot), scripts/refresh.sh, .github/workflows/pages.yml (secret GENRANK_API_KEY)
//   Output   : each response is also saved verbatim to data/raw/<endpoint>.json with the request URL,
//              HTTP status, ETag, quota left and fetched_at, so anyone can see what the API answered.
//
// The browser never calls the API: the docs say "Keep it on a server; never put it in a browser", and the API sends
// no Access-Control-Allow-Origin header (checked 2026-12-27), so a page on github.io could not read it anyway.
// The pages are prerendered from these saved responses (scripts/build.mjs) and link to the raw JSON.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

export const GENRANK_API_BASE = 'https://www.genrank.com/api/v2';
const ROOT = new URL('../', import.meta.url);
export const RAW_DIR = new URL('data/raw/', ROOT);
const ETAG_FILE = new URL('data/.etags.json', ROOT);   // gitignored: lets unchanged answers come back as 304
const CACHE_FILE = new URL('data/.cache.json', ROOT);  // gitignored: the body that goes with each ETag

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kst = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().replace('T', ' ').slice(0, 19) + ' KST';

/** data/raw/ file name for a request path, e.g. /categories/products-baby-toys/rankings -> categories__products-baby-toys__rankings.json */
export function rawName(path) {
  return path.replace(/^\/+/, '').replace(/\//g, '__') + '.json';
}

/** Public URL of the raw response file on the deployed site (relative to the site root). */
export function rawHref(path) {
  return 'data/raw/' + rawName(path);
}

export function createGenRankClient({
  key = process.env.GENRANK_API_KEY,
  language = 'ko',
  minIntervalMs = 6500,     // start at 10 requests a minute; re-paced from X-RateLimit-Limit after the first answer
  retries = 3,
  saveRaw = true,
  log = console,
} = {}) {
  if (!key || !key.startsWith('grk_')) {
    throw new Error('GENRANK_API_KEY (grk_...) is not set; the GenRank.com API needs it (Authorization: Bearer).');
  }
  let etags = {}, cache = {}, loaded = false, calls = 0, last = 0, quotaLeft = null;

  async function load() {
    if (loaded) return;
    if (existsSync(ETAG_FILE)) etags = JSON.parse(await readFile(ETAG_FILE));
    if (existsSync(CACHE_FILE)) cache = JSON.parse(await readFile(CACHE_FILE));
    loaded = true;
  }

  async function saveRawResponse(path, url, status, res, body) {
    if (!saveRaw) return;
    await mkdir(RAW_DIR, { recursive: true });
    const record = {
      source: 'GenRank.com API v2',
      request: { method: 'GET', url: url.toString(), headers: { Authorization: 'Bearer ${GENRANK_API_KEY}' } },
      status,
      etag: res.headers.get('etag'),
      quota_remaining_today: res.headers.get('x-quota-remaining'),
      fetched_at: kst(),
      response: body,
    };
    await writeFile(new URL(rawName(path), RAW_DIR), JSON.stringify(record, null, 1));
  }

  /** GET {BASE}{path}?language=..&params — returns the parsed JSON body. Retries 429/503/network errors. */
  async function get(path, params = {}) {
    await load();
    const url = new URL(GENRANK_API_BASE + path);
    url.searchParams.set('language', language);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    const id = url.pathname + url.search;
    let lastErr;
    for (let attempt = 0; attempt < retries; attempt++) {
      const wait = last + minIntervalMs - Date.now();
      if (calls > 0 && wait > 0) await sleep(wait);
      const headers = { Authorization: `Bearer ${key}`, Accept: 'application/json' };
      if (etags[id] && cache[id]) headers['If-None-Match'] = etags[id];
      calls++; last = Date.now();
      let res;
      try {
        res = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
      } catch (e) {
        lastErr = e; log.warn(`network error on ${id}: ${e.message}; retry ${attempt + 1}/${retries}`);
        await sleep(2000 * (attempt + 1)); continue;
      }
      quotaLeft = res.headers.get('x-quota-remaining') ?? quotaLeft;
      // Pace to the key's own per-minute limit (10/min for a site key, more for others), never faster.
      const perMin = Number(res.headers.get('x-ratelimit-limit'));
      if (perMin > 0) minIntervalMs = Math.ceil(60000 / perMin) + 200;
      if (res.status === 304) { await saveRawResponse(path, url, 304, res, cache[id]); return cache[id]; }
      if (res.ok) {
        const body = await res.json();
        const tag = res.headers.get('etag');
        if (tag) { etags[id] = tag; cache[id] = body; }
        await saveRawResponse(path, url, res.status, res, body);
        if (quotaLeft !== null && Number(quotaLeft) < 10) log.warn(`GenRank.com quota left today: ${quotaLeft}`);
        return body;
      }
      const err = await res.json().catch(() => ({}));   // errors are { error, code }
      if (res.status === 429 || res.status === 503) {
        const retryAfter = Number(res.headers.get('retry-after') || 0) || 60;
        if (err.code === 'QUOTA_EXCEEDED' || err.code === 'DAILY_QUOTA_EXCEEDED') throw new Error(`${res.status} ${err.code} on ${id}`);
        log.warn(`${res.status} ${err.code || ''} on ${id}, waiting ${retryAfter}s`);
        await sleep(retryAfter * 1000); continue;
      }
      throw new Error(`${res.status} ${err.code || ''} ${err.error || ''} on ${id}`);
    }
    throw lastErr || new Error(`gave up on ${id}`);
  }

  return {
    get,
    // Endpoints this site uses (see README "GenRank.com API 사용")
    runs: (weeks = 2) => get('/runs', { weeks }),                                         // GET /runs
    models: () => get('/models'),                                                         // GET /models
    category: (key) => get(`/categories/${key}`),                                         // GET /categories/{key}
    rankings: (key, limit = 10) => get(`/categories/${key}/rankings`, { limit }),         // GET /categories/{key}/rankings
    matrix: (key, limit = 10) => get(`/categories/${key}/matrix`, { limit }),             // GET /categories/{key}/matrix
    history: (key, weeks = 8, top = 10) => get(`/categories/${key}/history`, { weeks, top }), // GET /categories/{key}/history
    citations: (key, limit = 8) => get(`/categories/${key}/citations`, { limit, urls: 1 }),   // GET /categories/{key}/citations
    questions: (key, limit = 50) => get(`/categories/${key}/questions`, { limit }),       // GET /categories/{key}/questions
    // AI 말 바뀜 일지: per-AI, per-week mention of a question's top 10 brands (points[].model_id / mentioned / rank)
    questionHistory: (slug, weeks = 26) => get(`/questions/${slug}/history`, { weeks }),  // GET /questions/{slug}/history
    async persist() { await writeFile(ETAG_FILE, JSON.stringify(etags)); await writeFile(CACHE_FILE, JSON.stringify(cache)); },
    get calls() { return calls; },
    get quotaLeft() { return quotaLeft; },
  };
}
