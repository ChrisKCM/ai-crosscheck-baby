// One-off: write data/raw/ records for the responses of the last full GenRank.com fetch that were kept in the
// local ETag cache (data/.cache.json), so every endpoint behind the current pages has its raw answer in the repo.
// New fetches write data/raw/ directly (src/genrank-api.mjs).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { GENRANK_API_BASE, rawName } from '../src/genrank-api.mjs';
const cache = JSON.parse(readFileSync(new URL('../data/.cache.json', import.meta.url)));
const etags = JSON.parse(readFileSync(new URL('../data/.etags.json', import.meta.url)));
const at = process.argv[2];
mkdirSync(new URL('../data/raw/', import.meta.url), { recursive: true });
let n = 0;
for (const [id, body] of Object.entries(cache)) {
  const path = id.split('?')[0].replace('/api/v2', '');
  const f = new URL('../data/raw/' + rawName(path), import.meta.url);
  if (existsSync(f) && JSON.parse(readFileSync(f)).fetched_at > at) continue; // a newer live fetch is already there
  writeFileSync(f, JSON.stringify({ source: 'GenRank.com API v2', request: { method: 'GET', url: 'https://www.genrank.com' + id, headers: { Authorization: 'Bearer ${GENRANK_API_KEY}' } }, status: 200, etag: etags[id] || null, quota_remaining_today: null, fetched_at: at, response: body }, null, 1));
  n++;
}
console.log(`wrote ${n} raw records`);
