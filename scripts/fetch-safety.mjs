// Joins the brands in the GenRank.com snapshot (data/categories/*.json) with official recall records.
//   node scripts/fetch-safety.mjs            # CPSC is queried live (no key needed); KATS files are read from data/safety/sources/
//   node scripts/fetch-safety.mjs --offline  # reuse data/safety/.cpsc-cache.json, no network
// Sources (all usable without a personal API key; terms in README "안전 이력 자료"):
//   1) 국가기술표준원 제품안전 국내리콜정보 (공공데이터포털 파일데이터 15040696, 이용허락범위 제한 없음)
//   2) 국가기술표준원 제품안전 국외리콜정보 (공공데이터포털 파일데이터 15040707, 이용허락범위 제한 없음)
//   3) U.S. CPSC Recalls API (saferproducts.gov RestWebServices, public, no key)
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { parseCSV, detectBrand, matchDomestic, matchForeign, matchCPSC, hazardKo, brandSummary, isChildRecord, kindKo } from './safety-match.mjs';

const root = new URL('../', import.meta.url);
const OFFLINE = process.argv.includes('--offline');
const { brands } = JSON.parse(await readFile(new URL('data/safety/brands.json', root)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());

// 1) Which brands appear in this week's top lists?
const catDir = new URL('data/categories/', root);
const used = new Map(); // brandKey -> Set(entity ids)
const entityBrand = {};
for (const f of (await readdir(catDir)).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(await readFile(new URL(f, catDir)));
  for (const r of d.rankings?.rankings || []) {
    const k = detectBrand(r.name, brands);
    entityBrand[r.id] = k;
    if (k) { if (!used.has(k)) used.set(k, new Set()); used.get(k).add(r.id); }
  }
}
const active = brands.filter((b) => used.has(b.key));

// 2) KATS files
const SOURCES = {
  kats_kr: {
    id: 'kats_kr', short: '국표원 국내 리콜', name: '국가기술표준원 제품안전 국내리콜정보',
    org: '산업통상부 국가기술표준원 (공공데이터포털)', url: 'https://www.data.go.kr/data/15040696/fileData.do',
    file: 'data/safety/sources/kats_domestic_recall_20230809.csv', license: '공공데이터포털 이용허락범위 제한 없음 (무료)',
    dateField: '등록일',
  },
  kats_intl: {
    id: 'kats_intl', short: '국표원 해외 리콜', name: '국가기술표준원 제품안전 국외리콜정보',
    org: '산업통상부 국가기술표준원 (공공데이터포털)', url: 'https://www.data.go.kr/data/15040707/fileData.do',
    file: 'data/safety/sources/kats_foreign_recall_20210823.csv', license: '공공데이터포털 이용허락범위 제한 없음 (무료)',
    dateField: '공표일자',
  },
  cpsc: {
    id: 'cpsc', short: '미국 CPSC 리콜', name: 'U.S. Consumer Product Safety Commission Recalls API',
    org: '미국 소비자제품안전위원회(CPSC)', url: 'https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information',
    license: '미국 연방정부 공개 자료 (API 키 없이 공개 제공)',
  },
};
const recs = Object.fromEntries(active.map((b) => [b.key, []]));
for (const sid of ['kats_kr', 'kats_intl']) {
  const s = SOURCES[sid];
  const rows = parseCSV(await readFile(new URL(s.file, root), 'utf8'));
  const dates = rows.map((r) => r[s.dateField]).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x)).sort();
  Object.assign(s, { rows: rows.length, from: dates[0], to: dates.at(-1), checked: today });
  for (const r of rows) {
    for (const b of active) {
      const via = sid === 'kats_kr' ? matchDomestic(r, b) : matchForeign(r, b);
      if (!via) continue;
      recs[b.key].push(sid === 'kats_kr' ? {
        source: sid, via, date: r['등록일'], product: r['제품명'], model: r['모델명'].replace(/<br>.*/i, ''),
        brand: r['브랜드명'], firm: r['리콜사업자명'], kind: r['리콜종류'].replace('명령에따른리콜', '리콜명령').replace('권고에따른리콜', '리콜권고'),
        hazard: r['위해유형'] ? [r['위해유형']] : [], cat: r['법정제품분류'], url: s.url,
      } : {
        source: sid, via, date: r['공표일자'], product: r['리콜제품명'], model: r['리콜모델명'], brand: r['리콜브랜드명'],
        firm: r['제조사명'], kind: r['공표문조치내용'], hazard: hazardKo(r['안전기준위반내용']).length ? hazardKo(r['안전기준위반내용']) : [],
        note: r['안전기준위반내용'].slice(0, 140), url: s.url,
      });
    }
  }
}

// 3) CPSC (live, cached)
const cacheFile = new URL('data/safety/.cpsc-cache.json', root);
const cache = existsSync(cacheFile) ? JSON.parse(await readFile(cacheFile)) : {};
let calls = 0;
async function cpsc(alias) {
  if (OFFLINE) return cache[alias] || [];
  const url = new URL('https://www.saferproducts.gov/RestWebServices/Recall');
  url.searchParams.set('format', 'json'); url.searchParams.set('RecallTitle', alias);
  for (let a = 0; a < 3; a++) {
    calls++;
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 30000);
      const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'ai-crosscheck-baby (GitHub Pages; weekly)' } });
      clearTimeout(t);
      if (res.ok) { const j = await res.json(); cache[alias] = j; await sleep(1500); return j; }
      console.warn(`CPSC ${res.status} for ${alias}`);
    } catch (e) { console.warn(`CPSC error for ${alias}: ${e.message}`); }
    await sleep(5000 * (a + 1));
  }
  if (cache[alias]) { console.warn(`CPSC: using cached result for ${alias}`); return cache[alias]; }
  throw new Error(`CPSC unreachable for ${alias}`);
}
let cpscMax = '';
for (const b of active) {
  const seen = new Set();
  for (const alias of b.en || []) {
    for (const r of await cpsc(alias)) {
      if (seen.has(r.RecallNumber) || !matchCPSC(r, b)) continue;
      seen.add(r.RecallNumber);
      const date = (r.RecallDate || '').slice(0, 10);
      if (date > cpscMax) cpscMax = date;
      recs[b.key].push({
        source: 'cpsc', via: 'brand', date, product: (r.Products || []).map((p) => p.Name).filter(Boolean).join(', ').slice(0, 120),
        title: r.Title, hazard: hazardKo(`${r.Title} ${(r.Hazards || []).map((h) => h.Name).join(' ')}`),
        units: (r.Products || [])[0]?.NumberOfUnits || '', id: r.RecallNumber, url: r.URL,
        kind: kindKo(`${r.Title} ${(r.Products || []).map((p) => p.Name).join(' ')}`),
      });
    }
  }
}
Object.assign(SOURCES.cpsc, { checked: today, to: cpscMax, calls });
await writeFile(cacheFile, JSON.stringify(cache));

// 4) Output
const out = { generated_at: today, sources: Object.values(SOURCES).map(({ rows, dateField, file, ...s }) => ({ ...s, rows })), entityBrand, brands: {} };
for (const b of active) {
  const records = recs[b.key].map((r) => ({ ...r, child: isChildRecord(r) }))
    .sort((x, y) => Number(y.child) - Number(x.child) || (y.date || '').localeCompare(x.date || ''));
  out.brands[b.key] = { name: b.name, searched: { kr: (b.kr_brand || []).concat(b.kr_company || []), en: b.en || [] }, summary: brandSummary(records), records };
}
await writeFile(new URL('data/safety/safety.json', root), JSON.stringify(out, null, 1));
const hit = Object.values(out.brands).filter((x) => x.summary.total).length;
console.log(`safety: ${active.length} brands checked, ${hit} with brand-level records, CPSC calls ${calls}`);
