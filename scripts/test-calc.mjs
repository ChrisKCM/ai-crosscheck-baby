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

// built pages: no mock wording in the real-data build; every category diary has entries with GenRank.com links
const man = JSON.parse(readFileSync(new URL('../data/manifest.json', import.meta.url)));
if (!man.mock) {
  for (const c of man.categories) {
    const html = readFileSync(new URL(`../c/${c.key}/index.html`, import.meta.url), 'utf8');
    assert.ok(!html.includes('예시 데이터'), `mock wording in ${c.key}`);
    const entries = (html.match(/<article class="entry /g) || []).length;
    assert.ok(entries >= 5, `diary entries in ${c.key}: ${entries}`);
    assert.ok((html.match(/genrank\.com\/ko-kr\/w\//g) || []).length >= entries, `GenRank week link per entry in ${c.key}`);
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
assert.match(home, /id="diary"/);                        // the first screen is this week's diary, not a ranking
assert.match(home, /class="actbar"/);                    // bottom action bar: 비교함 · 공유 · 바뀌면 알림
assert.match(home, /다음 갱신/);
for (const c of man.categories) {
  assert.ok(home.includes(`https://www.genrank.com/ko-kr/w/${editionLabel(c.week_start)}/c/${c.key}"`), `home links GenRank week edition ${c.key}`);
  const html = readFileSync(new URL(`../c/${c.key}/index.html`, import.meta.url), 'utf8');
  assert.ok((html.match(/genrank\.com\/ko-kr\/q\//g) || []).length >= 3, `question links in ${c.key}`);
  // result → action: compare, share (unique URL per entry), alerts (feed), brand sheet
  assert.ok((html.match(/data-cmp="/g) || []).length >= 5, `compare buttons in ${c.key}`);
  assert.ok((html.match(/data-share/g) || []).length >= 5, `share links in ${c.key}`);
  assert.ok(html.includes(`c/${c.key}/feed.xml`), `category feed linked in ${c.key}`);
  assert.ok((html.match(/data-brand="/g) || []).length >= 10, `brand sheet links in ${c.key}`);
  const feed = readFileSync(new URL(`../c/${c.key}/feed.xml`, import.meta.url), 'utf8');
  assert.ok(feed.startsWith('<?xml') && (feed.match(/<entry>/g) || []).length >= 5 && feed.includes('GenRank.com'), `atom feed ${c.key}`);
}
const ics = readFileSync(new URL('../alert.ics', import.meta.url), 'utf8');
assert.ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=MO') && ics.includes('TZID=Asia/Seoul'), 'calendar reminder');
assert.ok(readFileSync(new URL('../compare/index.html', import.meta.url), 'utf8').includes('id="cmpGrid"'), 'compare page');
const appjs = readFileSync(new URL('../assets/app.js', import.meta.url), 'utf8');
for (const s2 of ['openSheet', 'comparePage', 'compare/?b=', 'navigator.share', 'renderEmptyState(']) assert.ok(appjs.includes(s2), `app.js has ${s2}`);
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
    // diary source: one GET /questions/{slug}/history answer per active question of the category
    for (const q of bundle.questions.questions.filter((x) => x.status === 'active' && !x.region_id)) {
      const path = `/questions/${q.slug}/history`;
      const raw = JSON.parse(readFileSync(new URL('../data/raw/' + rawName(path), import.meta.url)));
      assert.ok(raw.request.url.startsWith(GENRANK_API_BASE + path + '?language=ko'), `raw request url ${path}`);
      assert.ok(Array.isArray(raw.response.points) && raw.response.points.length > 0, `points in ${path}`);
      n++;
    }
    const html = readFileSync(new URL(`../c/${c.key}/index.html`, import.meta.url), 'utf8');
    assert.ok(html.includes('data/raw/questions__'), `category page links raw question histories ${c.key}`);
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

// ---------- AI 말 바뀜 일지 (scripts/diary.mjs) ----------
{
  const { buildDiary, stability } = await import('./diary.mjs');
  assert.equal(stability([6, 6, 6, 6, 6, 6, 6]).kind, 'steady');
  assert.equal(stability([6, 6, 6, 6, 6, 6, 6]).badge, '7주째 그대로');
  assert.equal(stability([2, 2, 5, 5, 1, 5, 4]).kind, 'wobbly');           // 코니스 에듀테이블 shape
  assert.equal(stability([4, 4, 4, 4, 4, 3, 0]).kind, 'gone');
  assert.equal(stability([0, 0, 0, 0, 0, 0, 3]).kind, 'new');
  assert.equal(stability([4, 4, 4, 4, 4, 3, 1]).kind, 'falling');
  assert.equal(stability([3, 3, 4, 4, 5, 5, 6]).kind, 'steady');             // 4 weeks running at 4+
  assert.equal(stability([1, 0, 1, 0, 1, 1, 0]).kind, 'quiet');
  // synthetic: 2 AIs, 1 question, 3 weeks; AI a swaps X→Y in week 3
  const surfaces = [{ model_id: 'a', name: 'A' }, { model_id: 'b', name: 'B' }];
  const ents = [{ id: 'x', slug: 'x', name: 'X' }, { id: 'y', slug: 'y', name: 'Y' }];
  const pts = [];
  const put = (w, m, id, on) => pts.push({ week_start: w, entity_id: id, model_id: m, mentioned: on, rank: on ? 1 : null });
  for (const w of ['w1', 'w2', 'w3']) { put(w, 'b', 'x', true); put(w, 'b', 'y', false); }
  put('w1', 'a', 'x', true); put('w1', 'a', 'y', false); put('w2', 'a', 'x', true); put('w2', 'a', 'y', false); put('w3', 'a', 'x', false); put('w3', 'a', 'y', true);
  put('w1', 'zz-retired', 'x', true);   // a retired surface is ignored
  const D = buildDiary({ surfaces, questions: [{ slug: 'q1', text: '질문' }], histories: { q1: { entities: ents, points: pts } } });
  assert.deepEqual(D.weeks, ['w1', 'w2', 'w3']);
  assert.equal(D.entries.length, 2);
  assert.equal(D.entries[0].week, 'w3');
  assert.equal(D.entries[0].toggles, 2);
  assert.deepEqual([D.entries[0].adds, D.entries[0].drops], [1, 1]);
  assert.deepEqual(D.entries[0].swaps.map((s) => [s.model, s.out, s.in, s.qText]), [['a', ['x'], ['y'], '질문']]);
  assert.equal(D.entries[1].toggles, 0);
  assert.deepEqual(D.brands.x.series, [2, 2, 1]);
  assert.deepEqual(D.brands.y.series, [0, 0, 1]);
  assert.equal(D.flip[0].model, 'a');
  // every diary number on the home page comes from the built diary (no hand-written figures)
  const site = JSON.parse(readFileSync(new URL('../data/site.json', import.meta.url), 'utf8'));
  const homeHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sumToggles = site.cats.reduce((a, c) => a + (c.toggles || 0), 0);
  assert.ok(homeHtml.includes(`<b>${sumToggles}번</b>`), 'home headline toggles = sum of category diaries');
  assert.ok(Object.keys(site.brands).length > 50, 'site.json brands for the sheet/compare');
  console.log(`diary tests passed: ${site.cats.length} category diaries, ${sumToggles} changes this week`);
}

// ---------- 이 기록에서만 보이는 사실 (scripts/findings.mjs) + AI 6명 단톡방 (assets/chat.js) ----------
{
  const { survival, solo, churn, firstMovers, forecast } = await import('./findings.mjs');
  const { chatSteps, chatHTML, forecastLine } = await import('../assets/chat.js');
  // toy category: 6 weeks, 3 AIs. brand a: named by 1 AI then vanishes; brand b: 3 AIs throughout; brand c: rises 0→0→1→3.
  const D = {
    models: ['m0', 'm1', 'm2'], weeks: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6'],
    brands: {
      a: { id: 'a', name: 'A', series: [1, 0, 0, 0, 0, 0], sets: [[1], [], [], [], [], []] },
      b: { id: 'b', name: 'B', series: [3, 3, 3, 3, 3, 3], sets: [[0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2]] },
      c: { id: 'c', name: 'C', series: [0, 0, 1, 3, 3, 3], sets: [[], [], [2], [0, 1, 2], [0, 1, 2], [0, 1, 2]] },
    },
    flip: [{ model: 'm0', toggles: 2, pairs: 10 }, { model: 'm1', toggles: 1, pairs: 10 }],
  };
  const sv = survival([{ key: 'k', code: 'k', D }], 4);
  assert.equal(sv.rows[0].c, 1);
  assert.deepEqual([sv.rows[0].n, sv.rows[0].kept], [1, 0]);           // a: week1 start only (w1+4 ≤ w6); c's 1-AI week w3 has no 4 weeks after
  assert.deepEqual([sv.rows[2].n, sv.rows[2].kept], [2, 2]);           // b from w1, w2 (3 AIs) stayed
  assert.equal(sv.one.goneNextPct, 50);                               // a gone next week; c (w3, 1 AI) not
  assert.equal(forecast(sv, 3).pct, 100);
  assert.equal(forecast(sv, 0), null);
  const so = solo([{ key: 'k', code: 'k', D }]);
  assert.equal(so.total, 2);
  assert.deepEqual(so.list.map((x) => [x.model, x.n, x.spread]).sort(), [['m1', 1, 0], ['m2', 1, 1]]);
  assert.equal(churn([{ key: 'k', code: 'k', short: 'K', D }])[0].pct, 15);
  const fm = firstMovers([{ key: 'k', code: 'k', D }]);
  assert.equal(fm.rises.length, 1); assert.deepEqual(fm.rises[0].early, ['m2']);
  // chat replay
  const cs = chatSteps([[1], [0, 1], [0, 1], [0]], ['X', 'Y'], ['2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06']);
  assert.deepEqual(cs.steps.filter((s) => s.kind !== 'day').map((s) => `${s.kind}:${s.ai || ''}`), ['say:Y', 'in:X', 'quiet:', 'out:Y']);
  assert.deepEqual(cs.steadyAIs, []); assert.deepEqual(cs.flips[0], { ai: 'X', n: 1 });
  assert.equal(forecastLine({ c: 4, label: 'AI 4곳', n: 100, kept: 92, pct: 92 }).tone, 'ok');
  assert.equal(forecastLine({ c: 1, label: 'AI 1곳', n: 500, kept: 265, pct: 53 }).tone, 'warn');
  const h = chatHTML({ name: '<b>', sets: [[0], [0]], models: ['X'], weeks: ['2026-11-15', '2026-11-22'], fc: { c: 1, label: 'AI 1곳', n: 10, kept: 5, pct: 50 } });
  assert.ok(!h.includes('<b></b>') && h.includes('&lt;b&gt;'), 'chat escapes names');
  assert.match(h, /X<\/b>는 2주 동안 한 번도 말을 안 바꾸고/);
  // the built site carries the same numbers
  const f = JSON.parse(readFileSync(new URL('../data/findings.json', import.meta.url), 'utf8'));
  const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(home.includes(`${f.survival.one.keptPct}%`) && home.includes(`${f.survival.many.keptPct}%`), 'home shows the survival finding');
  assert.ok(home.includes('data-chat') && home.includes('다음 달 예보'), 'home shows a chat replay with the forecast');
  const site = JSON.parse(readFileSync(new URL('../data/site.json', import.meta.url), 'utf8'));
  for (const b of Object.values(site.brands)) {
    assert.equal(b.sets.length, b.series.length); b.sets.forEach((s, i) => assert.equal(s.length, b.series[i]));
    if (b.series.at(-1)) assert.ok(b.fc && b.fc.pct >= 0 && b.fc.pct <= 100);
  }
  console.log(`findings + chat tests passed: survival 1 AI ${f.survival.one.keptPct}% vs 4+ AIs ${f.survival.many.keptPct}%, ${Object.keys(site.brands).length} brands with a chat replay`);
}
