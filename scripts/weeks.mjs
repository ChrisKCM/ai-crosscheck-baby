// GenRank.com week helpers. A GenRank.com week starts Sunday 00:00 KST (API week_start = that Sunday).
// Its edition label on the site is the ISO week of the Monday that follows, e.g. week_start 2026-12-20
// -> '2026-52', 2026-12-27 -> '2026-53' (page https://www.genrank.com/ko-kr/w/2026-53/c/{key}).

export function editionLabel(weekStart) {
  if (!weekStart) return '';
  const d = new Date(`${weekStart}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1); // Monday
  const t = new Date(d);
  t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7)); // Thursday of this ISO week
  const year = t.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((t - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${year}-${String(week).padStart(2, '0')}`;
}

/** The Monday 06:00 KST after a KST timestamp 'YYYY-MM-DD HH:MM KST' (the next scheduled refresh). */
export function nextMonday(kst) {
  const [day, hm] = String(kst).split(' ');
  const d = new Date(`${day}T00:00:00Z`);
  const dow = d.getUTCDay(); // 0 Sun .. 6 Sat
  let add = (8 - dow) % 7;
  if (add === 0 && hm >= '06:00') add = 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}
