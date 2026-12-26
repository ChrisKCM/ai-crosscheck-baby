// Pure helpers that join GenRank.com items to official recall records.
// Tested in scripts/test-calc.mjs. No network here.

/** Normalize a name for comparison: drop spaces, brackets, dots, case. */
export const norm = (s) => String(s ?? '').toUpperCase().replace(/[\s()（）\[\]·.,_\-]/g, '');

/** Which dictionary brand does a GenRank item name belong to? First match wins (order matters: 조이로 before 조이). */
export function detectBrand(itemName, brands) {
  const n = ` ${String(itemName ?? '').toLowerCase()} `;
  for (const b of brands) {
    for (const d of b.detect || []) {
      const t = d.toLowerCase();
      // "조이 " style tokens need the trailing space; everything else is a plain substring.
      if (t.endsWith(' ') ? n.includes(` ${t}`) || n.startsWith(` ${t}`) : n.includes(t)) return b.key;
    }
  }
  return null;
}

/** Simple RFC 4180 CSV parser (quoted fields, embedded commas/newlines). */
export function parseCSV(text) {
  const rows = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.length > 1 || r[0]);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^\uFEFF/, '').trim(), (r[i] ?? '').trim()])));
}

/**
 * Domestic KATS recall row vs brand.
 * 'brand'   : 브랜드명 equals one of kr_brand, or starts with a kr_prefix.
 * 'company' : 리콜사업자명/제조사명 contains a kr_company name (shown separately as "같은 회사").
 */
export function matchDomestic(row, b) {
  const bn = norm(row['브랜드명']);
  if (bn && ((b.kr_brand || []).some((x) => norm(x) === bn) || (b.kr_prefix || []).some((x) => bn.startsWith(norm(x))))) return 'brand';
  const co = norm(`${row['리콜사업자명']}|${row['제조사명']}`);
  if ((b.kr_company || []).some((x) => co.includes(norm(x)))) return 'company';
  return null;
}

const wordRe = (alias) => new RegExp(`(^|[^A-Za-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]*')}($|[^A-Za-z0-9])`, 'i');

/** Foreign KATS recall row vs brand (brand field, then manufacturer, then model/product as whole words). */
export function matchForeign(row, b) {
  const bn = norm(row['리콜브랜드명']);
  const names = [...(b.en || []), ...(b.kr_brand || [])].map(norm).filter((x) => x.length >= 3);
  if (bn && names.some((x) => bn === x || bn.startsWith(x))) return 'brand';
  const mf = norm(row['제조사명']);
  if (mf && (b.en || []).map(norm).filter((x) => x.length >= 4).some((x) => mf.startsWith(x))) return 'brand';
  const text = `${row['리콜모델명']} ${row['리콜제품명']}`;
  if ((b.en || []).filter((x) => x.length >= 4).some((x) => wordRe(x).test(text))) return 'brand';
  return null;
}

/** CPSC recall JSON vs brand: whole-word alias in the title or a firm/product name. */
export function matchCPSC(rec, b) {
  const firms = ['Manufacturers', 'Importers', 'Distributors', 'Products'].flatMap((k) => (rec[k] || []).map((x) => x.Name || ''));
  const hay = [rec.Title || '', ...firms].join(' | ');
  if ((b.en_exclude || []).some((x) => hay.toLowerCase().includes(x.toLowerCase()))) return null;
  if (!(b.en || []).some((x) => wordRe(x).test(hay))) return null;
  // Guard against records whose title and body disagree (seen in CPSC data: a title naming one firm
  // over another firm's product). The brand must also appear in the recall URL or a firm/product name.
  const body = [(rec.URL || '').replace(/[-/]/g, ' '), ...firms].join(' | ');
  return (b.en || []).some((x) => wordRe(x).test(body)) ? 'brand' : null;
}

const CHILD_EN = /\b(baby|babies|infant|toddler|child|children|kid|kids|youth|toy|toys|game|crib|cribs|bassinet|cradle|nursery|stroller|car seat|high ?chair|booster|bouncer|swing|rocker|sleeper|play ?yard|playpen|pacifier|teether|bottle|sippy|bib|diaper|changing|gate|walker|jumper|activity|rattle|doll|puzzle|blocks|bunk|loft bed|dresser|chest|wardrobe|bed rail|monitor|carrier|sling|sterilizer|formula|breast ?pump|school)(e?s)?\b/i;
const CHILD_KO = /(어린이|유아|아동|신생아|아기|영아|완구|장난감|유모차|카시트|보호장치|아기침대|놀이|학용품|젖병|수유|기저귀)/;
/** Is this record about a product for babies or children? (keyword test on category/product/title) */
export function isChildRecord(r) {
  if (r.source === 'cpsc') return CHILD_EN.test(`${r.title} ${r.product}`);
  return CHILD_KO.test(`${r.cat || ''} ${r.product || ''}`);
}

const HAZ = [
  [/suffocat/i, '질식'], [/chok/i, '질식'], [/strangulat/i, '목 졸림'], [/entrap/i, '끼임'], [/fall/i, '낙상'],
  [/tip[- ]?over/i, '넘어짐'], [/burn/i, '화상'], [/fire/i, '화재'], [/shock|electrocut/i, '감전'], [/lacerat|cut/i, '베임'],
  [/lead|phthalate|chemical/i, '유해물질'], [/magnet/i, '자석 삼킴'], [/ingest|swallow/i, '삼킴'], [/drown/i, '익사'],
  [/injury|impact/i, '부상'],
];
/** Korean hazard tags from an English recall title/hazard text. */
export function hazardKo(text) {
  const out = [];
  for (const [re, ko] of HAZ) if (re.test(text || '') && !out.includes(ko)) out.push(ko);
  return out;
}

/** Summary for one brand: counts by source and the newest brand-level record. */
export function brandSummary(records, sinceYear = 2017) {
  const own = records.filter((r) => r.via === 'brand').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const child = own.filter((r) => r.child);
  const bySource = {};
  for (const r of own) bySource[r.source] = (bySource[r.source] || 0) + 1;
  return {
    total: own.length, child: child.length, recentChild: child.filter((r) => (r.date || '') >= `${sinceYear}`).length,
    company: records.filter((r) => r.via === 'company').length, bySource,
    latest: own[0] || null, latestChild: child[0] || null,
  };
}

/** Does a recall record name the same product line as a GenRank item? ("Joolz Aer 2" vs "Aer2 ... Adapters")
 *  Uses the item name minus its brand words; needs a token of 3+ characters with a digit or 5+ letters. */
export function sameLine(itemName, brand, rec) {
  const strip = [...(brand.detect || []), ...(brand.en || []), ...(brand.kr_brand || [])].map(norm).filter(Boolean);
  let rest = norm(itemName);
  for (const s of strip.sort((a, b) => b.length - a.length)) rest = rest.replace(s, '');
  if (!(rest.length >= 3 && (/\d/.test(rest) || rest.length >= 5)) || !/^[A-Z0-9+]+$/.test(rest)) return false;
  return norm(`${rec.title || ''} ${rec.product || ''} ${rec.model || ''}`).includes(rest);
}

const KIND = [
  [/\btoys?\b/i, '장난감'],
  [/car seat adapter/i, '카시트 어댑터'], [/car seat/i, '카시트'], [/stroller/i, '유모차'], [/high ?chair/i, '하이체어'], [/sterilizer/i, '젖병 소독기'],
  [/bottle/i, '젖병'], [/breast ?pump/i, '유축기'], [/monitor/i, '베이비 모니터'], [/crib|bassinet|cradle/i, '아기침대'], [/chest|dresser|wardrobe/i, '서랍장·수납장'],
  [/gate/i, '안전문'], [/pacifier|teether/i, '공갈젖꼭지·치발기'], [/swing|rocker|bouncer|sleeper/i, '스윙·바운서'], [/bib/i, '턱받이'], [/lounger/i, '아기 라운저'],
  [/costume|garment|hoodie|jacket|pajama|boot|shoe/i, '의류·신발'], [/gym/i, '아기 체육관'], [/charger|power bank/i, '충전기'], [/game|toy|figure|doll|puzzle|block/i, '장난감'],
];
/** Short Korean product type for an English recall title/product (for readers who skip English). */
export function kindKo(text) {
  for (const [re, ko] of KIND) if (re.test(text || '')) return ko;
  return '';
}
