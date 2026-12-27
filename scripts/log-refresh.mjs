// Appends one line to data/refresh-log.json after a refresh, so every weekly update is visible in the repo
// (and on the page as '마지막 갱신 / 다음 갱신').
//   node scripts/log-refresh.mjs --by=hark-scheduled     # scripts/refresh.sh (GenRank.com + recalls)
//   node scripts/log-refresh.mjs --by=github-actions     # .github/workflows/pages.yml (recalls only, no key)
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { editionLabel } from './weeks.mjs';

const root = new URL('../', import.meta.url);
const file = new URL('data/refresh-log.json', root);
const by = (process.argv.find((a) => a.startsWith('--by=')) || '--by=manual').slice(5);
const manifest = JSON.parse(await readFile(new URL('data/manifest.json', root)));
const safety = existsSync(new URL('data/safety/safety.json', root)) ? JSON.parse(await readFile(new URL('data/safety/safety.json', root))) : { sources: [], brands: {} };
const log = existsSync(file) ? JSON.parse(await readFile(file)) : { about: '', entries: [] };
log.about = 'One entry per refresh. genrank_week changes only when GenRank.com finished a newer weekly run (checked with GET /runs). cpsc_checked is the day the CPSC Recalls API was queried.';
log.schedule = {
  genrank: 'Mondays 06:00 KST: scripts/refresh.sh --push (scheduled job outside GitHub; holds the API key). Also the "GenRank.com API fetch" step of .github/workflows/pages.yml whenever the repo secret GENRANK_API_KEY is set. Requests: src/genrank-api.mjs; raw answers: data/raw/',
  recalls: 'Mondays 07:00 KST: GitHub Actions schedule in .github/workflows/pages.yml (CPSC recalls + rebuild, no key needed)',
};
const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') + ' KST';
const week = manifest.categories?.[0]?.week_start;
const prev = log.entries.at(-1);
const cpsc = (safety.sources || []).find((s) => s.id === 'cpsc');
const records = Object.values(safety.brands || {}).reduce((a, b) => a + (b.records?.length || 0), 0);
log.entries.push({
  at: kst, by, genrank_week: week, genrank_edition: editionLabel(week),
  genrank_new_week: prev ? prev.genrank_week !== week : true,
  genrank_fetched_at: manifest.generated_at, genrank_api_calls: process.env.GENRANK_API_CALLS ? Number(process.env.GENRANK_API_CALLS) : undefined, cpsc_checked: cpsc?.checked || null, recall_records_matched: records,
});
log.entries = log.entries.slice(-60);
await writeFile(file, JSON.stringify(log, null, 1) + '\n');
console.log(`refresh-log: ${kst} by ${by}, GenRank week ${week} (${editionLabel(week)}), CPSC checked ${cpsc?.checked}`);
