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

// ---- safety join (scripts/safety-match.mjs, scripts/headline.mjs) ----
import { norm, detectBrand, parseCSV, matchDomestic, matchForeign, matchCPSC, hazardKo, isChildRecord, sameLine, kindKo, brandSummary } from './safety-match.mjs';
import { safetyLine, headlineFor, pickRecord } from './headline.mjs';
const dict = JSON.parse(readFileSync(new URL('../data/safety/brands.json', import.meta.url))).brands;
const B = Object.fromEntries(dict.map((b) => [b.key, b]));
assert.equal(norm(' Joolz (Aer) 2 '), 'JOOLZAER2');
assert.equal(detectBrand('조이로 JR2', dict), 'joyro');            // not 조이(Joie)
assert.equal(detectBrand('조이 아이스핀 360', dict), 'joie');
assert.equal(detectBrand('아기 침대(SNIGLAR 스니글라르)', dict), 'ikea');
assert.equal(detectBrand('이글루 S4+', dict), 'iglu');
assert.equal(detectBrand('전혀 모르는 브랜드', dict), null);
assert.deepEqual(parseCSV('a,b\n"x, y",2\n'), [{ a: 'x, y', b: '2' }]);
// domestic: exact brand, prefix, company-only; '아이글루' must not match '이글루'
assert.equal(matchDomestic({ 브랜드명: '탑텐키즈', 리콜사업자명: '㈜테소로', 제조사명: '' }, B.topten), 'brand');
assert.equal(matchDomestic({ 브랜드명: '에뜨와', 리콜사업자명: '아가방앤컴퍼니', 제조사명: '' }, B.agabang), 'company');
assert.equal(matchDomestic({ 브랜드명: '아이글루', 리콜사업자명: '(주)분당ENG', 제조사명: '' }, B.iglu), null);
assert.equal(matchDomestic({ 브랜드명: '조이락', 리콜사업자명: '', 제조사명: '' }, B.joie), null);
assert.equal(matchForeign({ 리콜브랜드명: 'Bugaboo', 제조사명: '', 리콜모델명: '', 리콜제품명: '' }, B.bugaboo), 'brand');
assert.equal(matchForeign({ 리콜브랜드명: '', 제조사명: '', 리콜모델명: 'Shape sorter', 리콜제품명: '' }, B.hape), null);
// CPSC: whole word, exclude the unrelated fitness company, reject title/body mismatch
const cp = (Title, URL, firm = '') => ({ Title, URL, Manufacturers: firm ? [{ Name: firm }] : [], Products: [] });
assert.equal(matchCPSC(cp('Bugaboo Recalls Strollers', 'https://x/Bugaboo-Recalls-Strollers'), B.bugaboo), 'brand');
assert.equal(matchCPSC(cp('Cybex International Recalls Leg Press', 'https://x/Cybex-International-Recalls'), B.cybex), null);
assert.equal(matchCPSC(cp('Joolz Recalls Aer2 adapters', 'https://x/CooCooBaby-Baby-Loungers-Recalled'), B.joolz), null);
assert.equal(matchCPSC(cp('Shapes Toy Recall', 'https://x/Shapes'), B.hape), null);
assert.deepEqual(hazardKo('Due to Fall and Choking Hazards'), ['질식', '낙상']);
assert.equal(isChildRecord({ source: 'cpsc', title: 'IKEA Recalls Garlic Presses', product: '' }), false);
assert.equal(isChildRecord({ source: 'cpsc', title: 'Bugaboo Recalls Giraffe High Chairs', product: '' }), true);
assert.equal(isChildRecord({ source: 'kats_kr', cat: '어린이>완구', product: '완구' }), true);
assert.equal(kindKo('Brunch & Go Stroller Toys'), '장난감');
assert.equal(sameLine('Joolz Aer 2', B.joolz, { title: 'Joolz Recalls Aer2 Car Seat Adapters' }), true);
assert.equal(sameLine('부가부 폭스5 리뉴', B.bugaboo, { title: 'Bugaboo Recalls Strollers' }), false);
const recs = [{ via: 'brand', child: true, date: '2025-06-12', source: 'cpsc' }, { via: 'brand', child: false, date: '2025-07-01', source: 'cpsc' }, { via: 'company', child: true, date: '2019-01-01', source: 'kats_kr' }];
const sm = brandSummary(recs);
assert.equal(sm.total, 2); assert.equal(sm.child, 1); assert.equal(sm.company, 1); assert.equal(sm.latestChild.date, '2025-06-12');
// wording never claims safety; no brand key -> '대조 전'
assert.equal(safetyLine({ brandKey: null }).badge, '대조 전');
assert.equal(safetyLine({ brandKey: 'x', recs: [] }).badge, '일치 기록 없음');
const mk = (name, count, rank, r) => ({ name, rank, agree: { count, of: 6 }, brandKey: 'k', brandName: name, recs: r });
const r1 = { via: 'brand', child: true, date: '2024-01-01', source: 'cpsc', product: 'Stroller', kind: '유모차', hazard: ['낙상'] };
const hd = headlineFor({ key: 'products-baby-strollers', name: '유모차', items: [mk('A', 4, 1, [r1]), mk('B', 6, 2, [r1]), mk('C', 6, 3, [])] });
assert.equal(hd.target.name, 'B'); // most AIs first
assert.match(hd.plain, /AI 6곳이 모두 추천한 B/);
assert.equal(headlineFor({ key: 'x', name: 'x', items: [mk('C', 6, 1, [])] }).target, null);
assert.equal(pickRecord([{ title: 'garlic press' }, { title: 'crib' }], 'products-baby-nursery').title, 'crib');

// built pages: no mock wording in the real-data build; every category page has a GenRank link per item
const man = JSON.parse(readFileSync(new URL('../data/manifest.json', import.meta.url)));
if (!man.mock) {
  for (const c of man.categories) {
    const html = readFileSync(new URL(`../c/${c.key}/index.html`, import.meta.url), 'utf8');
    assert.ok(!html.includes('예시 데이터'), `mock wording in ${c.key}`);
    const items = (html.match(/<li class="item[ "]/g) || []).length;
    const links = (html.match(/genrank\.com\/ko-kr\/e\//g) || []).length;
    assert.ok(items > 0 && links >= items, `GenRank link per item in ${c.key}`);
    assert.ok(html.includes('og:image') && html.includes('<title>'), `meta in ${c.key}`);
  }
  assert.ok(!readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes('예시 데이터'));
}
console.log('safety + build tests passed');

// ---- v3: GenRank.com link at every data block, edition labels, refresh log, SEO meta ----
import { editionLabel, nextMonday } from './weeks.mjs';
assert.equal(editionLabel('2026-10-25'), '2026-44');
assert.equal(editionLabel('2026-12-20'), '2026-52');   // seen on genrank.com: /ko-kr/w/2026-52/c/...
assert.equal(editionLabel('2026-12-27'), '2026-53');
assert.equal(editionLabel('2027-01-03'), '2027-01');
assert.equal(nextMonday('2026-12-27 14:30 KST'), '2026-12-28');
assert.equal(nextMonday('2026-12-28 06:05 KST'), '2027-01-04');

const pagesToCheck = ['index.html', ...man.categories.map((c) => `c/${c.key}/index.html`), ...readdirSync(new URL('../b/', import.meta.url)).map((d) => `b/${d}/index.html`)];
const titles = new Set(), descs = new Set();
let blocks = 0;
for (const f of pagesToCheck) {
  const html = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  // every element marked data-block (a place that shows data) must link to a GenRank.com page before its <!--/db--> end mark
  const starts = [...html.matchAll(/data-block="([^"]+)"/g)];
  assert.ok(starts.length > 0, `no data blocks in ${f}`);
  for (const m of starts) {
    const end = html.indexOf('<!--/db-->', m.index);
    assert.ok(end > m.index, `data block ${m[1]} in ${f} has no end mark`);
    const seg = html.slice(m.index, end);
    assert.match(seg, /href="https:\/\/www\.genrank\.com\/ko-kr\/(c|w|e|q|sources)[^"]*"/, `data block ${m[1]} in ${f} has no GenRank.com link`);
    blocks++;
  }
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const desc = html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(!titles.has(title), `duplicate title ${title}`); titles.add(title);
  assert.ok(!descs.has(desc), `duplicate description in ${f}`); descs.add(desc);
  assert.match(html, /<link rel="canonical" href="https:\/\/chriskcm\.github\.io\/ai-crosscheck-baby\/[^"]*">/, `canonical in ${f}`);
  assert.match(html, /<meta property="og:image" content="https:\/\/chriskcm\.github\.io\/ai-crosscheck-baby\/og\/[^"]+\.png">/, `og:image in ${f}`);
  assert.match(html, /application\/ld\+json/, `JSON-LD in ${f}`);
  assert.ok(!html.includes('예시 데이터'), `mock wording in ${f}`);
}
const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.match(home, /"@type":"Dataset"/);
assert.match(home, /id="finder"/);                       // the first screen is the "지금 사려는 것" search
assert.match(home, /마지막 갱신/); assert.match(home, /다음 갱신/);
for (const c of man.categories) {
  assert.ok(home.includes(`https://www.genrank.com/ko-kr/c/${c.key}"`), `home links GenRank category ${c.key}`);
  assert.ok(home.includes(`https://www.genrank.com/ko-kr/w/${editionLabel(c.week_start)}/c/${c.key}"`), `home links GenRank week edition ${c.key}`);
  const html = readFileSync(new URL(`../c/${c.key}/index.html`, import.meta.url), 'utf8');
  assert.ok((html.match(/genrank\.com\/ko-kr\/q\//g) || []).length >= 3, `question links in ${c.key}`);
  // every result ends with the four next steps, as plain links
  const items = (html.match(/<li class="item[ "]/g) || []).length;
  for (const cls of ['act-gr', 'act-rec', 'act-pick', 'act-share']) assert.equal((html.match(new RegExp(`class="act ${cls}`, 'g')) || []).length, items, `${cls} per item in ${c.key}`);
}
// the client-side slip (home search results) carries the same GenRank.com link and actions
const appjs = readFileSync(new URL('../assets/app.js', import.meta.url), 'utf8');
for (const s of ['act-gr', 'act-rec', 'act-pick', 'act-share', 'it.grWeek', 'it.gr']) assert.ok(appjs.includes(s), `app.js slip has ${s}`);
const sitemap = readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');
assert.equal((sitemap.match(/<loc>/g) || []).length, pagesToCheck.length);
const log = JSON.parse(readFileSync(new URL('../data/refresh-log.json', import.meta.url)));
assert.ok(log.entries.length > 0 && log.entries.at(-1).genrank_week === man.categories[0].week_start, 'refresh log matches snapshot');
console.log(`v3 tests passed: ${blocks} data blocks across ${pagesToCheck.length} pages each link to GenRank.com`);

// GenRank.com API provenance: every block's data has its raw API answer in data/raw/ (written by src/genrank-api.mjs)
import { GENRANK_API_BASE, rawName } from '../src/genrank-api.mjs';
import { execSync } from 'node:child_process';
{
  const man2 = JSON.parse(readFileSync(new URL('../data/manifest.json', import.meta.url)));
  const client = readFileSync(new URL('../src/genrank-api.mjs', import.meta.url), 'utf8');
  assert.match(client, /await fetch\(url/); assert.match(client, /Authorization: `Bearer \$\{key\}`/); assert.match(client, /process\.env\.GENRANK_API_KEY/);
  let n = 0;
  for (const c of man2.categories) {
    const bundle = JSON.parse(readFileSync(new URL(`../data/categories/${c.key}.json`, import.meta.url)));
    for (const ep of ['', '/rankings', '/matrix', '/history', '/citations', '/questions']) {
      const path = `/categories/${c.key}${ep}`;
      const raw = JSON.parse(readFileSync(new URL('../data/raw/' + rawName(path), import.meta.url)));
      assert.ok(raw.request.url.startsWith(GENRANK_API_BASE + path + '?language=ko'), `raw request url ${path}`);
      assert.ok([200, 304].includes(raw.status) && /KST$/.test(raw.fetched_at), `raw status/fetched_at ${path}`);
      const field = { '': 'detail', '/rankings': 'rankings', '/matrix': 'matrix', '/history': 'history', '/citations': 'citations', '/questions': 'questions' }[ep];
      assert.deepEqual(raw.response, bundle[field], `data/categories/${c.key}.json ${field} is the API answer`);
      n++;
    }
    const html = readFileSync(new URL(`../c/${c.key}/index.html`, import.meta.url), 'utf8');
    assert.ok(html.includes(`data/raw/${rawName(`/categories/${c.key}/rankings`)}`), `category page links raw rankings ${c.key}`);
  }
  // the key never lands in the repo or on a page
  const tracked = execSync('git ls-files -co --exclude-standard', { cwd: new URL('..', import.meta.url) }).toString().split('\n').filter((f) => f && !/\.(png|jpg|woff2?|ttf|mp4)$/.test(f));
  for (const f of tracked) {
    let t; try { t = readFileSync(new URL('../' + f, import.meta.url), 'utf8'); } catch { continue; }
    assert.ok(!/grk_[A-Za-z0-9]{12,}/.test(t), `no GenRank API key in ${f}`);
  }
  console.log(`API provenance tests passed: ${n} raw GenRank.com API answers match the snapshot; no key in ${tracked.length} files`);
}

// ---------- 화면 상태 처리 (assets/states.js): empty · slow · error · stale ----------
{
  const states = await import('../assets/states.js');
  for (const fn of ['renderLoadingState', 'renderEmptyState', 'renderErrorState', 'renderStaleNotice', 'classifyError']) {
    assert.equal(typeof states[fn], 'function', `assets/states.js exports ${fn}`);
  }
  assert.equal(states.classifyError({ kind: 'offline' }), 'offline');
  assert.equal(states.classifyError(new Error('응답이 10초 넘게 없어요')), 'timeout');
  assert.equal(states.classifyError(new Error('HTTP 503')), 'http');
  assert.equal(states.classifyError(new Error('Unexpected token < in JSON')), 'data');
  const wk = Date.parse('2026-12-27T00:00:00+09:00');
  assert.equal(states.dataAgeDays({ week: '2026-12-27' }, wk + 3 * 864e5), 3);
  assert.equal(states.dataAgeDays({}, wk), null, 'missing week → null → "측정 주 정보가 없어요" notice');
  assert.ok(states.dataAgeDays({ week: '2026-12-27' }, wk + 20 * 864e5) > states.STALE_DAYS, 'stale after STALE_DAYS');
  const { readFileSync: rf } = await import('node:fs');
  const home = rf(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(home.includes('id="dataState"') && home.includes('data-health='), 'every page has the stale-data slot and build health');
  assert.ok(home.includes('pretendard'), 'Pretendard web font linked');
  const app = rf(new URL('../assets/app.js', import.meta.url), 'utf8');
  for (const fn of ['renderLoadingState(', 'renderEmptyState(', 'renderErrorState(', 'renderStaleNotice(']) assert.ok(app.includes(fn), `app.js uses ${fn}`);
  const site = JSON.parse(rf(new URL('../data/site.json', import.meta.url), 'utf8'));
  assert.ok(site.health && Array.isArray(site.health.emptyCats), 'site.json carries health');
  console.log('screen state tests passed: empty, slow, error, stale');
}
