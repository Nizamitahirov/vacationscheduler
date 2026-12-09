// shared/dates.js — 'YYYY-MM-DD' sətirləri ilə UTC əsaslı tarix funksiyaları (brauzer + Node)
const DAY = 86400000;
export function toDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }
export function iso(d) { return d.toISOString().slice(0, 10); }
export function addDays(s, n) { return iso(new Date(toDate(s).getTime() + n * DAY)); }
export function diffDays(a, b) { return Math.round((toDate(b) - toDate(a)) / DAY); } // b - a
export function dow(s) { return toDate(s).getUTCDay(); } // 0 = bazar
export function addMonths(s, n) {
  const d = toDate(s); const day = d.getUTCDate();
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last)); return iso(r);
}
export function addYears(s, n) { return addMonths(s, 12 * n); }
export function minDate(a, b) { return a < b ? a : b; }
export function maxDate(a, b) { return a > b ? a : b; }
export function overlaps(a1, a2, b1, b2) { return a1 <= b2 && b1 <= a2; }
export function eachDay(a, b, fn) { for (let d = a; d <= b; d = addDays(d, 1)) fn(d); }
export function isValidISO(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(toDate(s)) === s; }
/** Bakı vaxtı ilə bu gün */
export function todayBaku(now = new Date()) { return iso(new Date(now.getTime() + 4 * 3600000)); }
export function round2(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }
