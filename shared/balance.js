// shared/balance.js — İş ili üzrə balans: hüquq, FIFO silinmə, 3 göstərici, izah, plan faizi
import { addYears, addDays, diffDays, round2 } from './dates.js';

export const DEFAULT_SENIORITY = [{ minYears: 5, days: 2 }, { minYears: 10, days: 4 }, { minYears: 15, days: 6 }];
export const DEFAULT_DEDUCTION_ORDER = ['base', 'position_extra', 'seniority', 'social', 'collective', 'other', 'adjustment'];
export const COMPONENT_LABELS = {
  base: { az: 'Əsas məzuniyyət', en: 'Base leave', kind: 'esas' },
  position_extra: { az: 'Vəzifəyə görə əlavə', en: 'Position extra', kind: 'elave' },
  seniority: { az: 'Staja görə əlavə', en: 'Seniority extra', kind: 'elave' },
  social: { az: 'Sosial əlavə məzuniyyət', en: 'Social extra', kind: 'elave' },
  collective: { az: 'Kollektiv müqavilə üzrə əlavə', en: 'Collective agreement extra', kind: 'elave' },
  other: { az: 'Digər əlavə', en: 'Other extra', kind: 'elave' },
  adjustment: { az: 'HR düzəlişi', en: 'HR adjustment', kind: 'elave' },
};
/** Balansa təsir edən statuslar */
export const PENDING_STATUSES = ['submitted', 'hr_review', 'manager_approval'];
export const RESERVED_STATUSES = ['approved', 'confirmed'];

/** İşə qəbuldan `until` tarixinə qədər başlamış iş illəri */
export function workYearsFor(hireDate, until) {
  const out = []; let start = hireDate; let i = 0;
  while (start <= until && i < 80) { const next = addYears(hireDate, i + 1); out.push({ index: i, start, end: addDays(next, -1) }); start = next; i++; }
  return out;
}

export function seniorityYears(emp, atDate) {
  return Math.floor(((emp.priorExperienceDays || 0) + Math.max(0, diffDays(emp.hireDate, atDate))) / 365.25);
}

export function seniorityDays(years, rules = DEFAULT_SENIORITY) {
  let d = 0; for (const r of rules) if (years >= r.minYears) d = Math.max(d, r.days); return d;
}

/** Bir iş ilinin hüquq komponentləri */
export function entitlementComponents(emp, wy, ctx) {
  const comps = [];
  const base = ctx.baseDays ?? 21;
  comps.push({ type: 'base', days: base, source: `Vəzifə: ${ctx.positionTitle || '—'}`, legalRef: 'Əmək Məcəlləsi — əsas məzuniyyət' });
  if (ctx.positionExtraDays) comps.push({ type: 'position_extra', days: ctx.positionExtraDays, source: 'Vəzifəyə görə əlavə', legalRef: '' });
  const yrs = seniorityYears(emp, wy.start);
  const sd = seniorityDays(yrs, ctx.seniorityRules);
  if (sd) comps.push({ type: 'seniority', days: sd, source: `Ümumi staj iş ilinin əvvəlinə: ${yrs} il`, legalRef: 'Əmək Məcəlləsi — staja görə əlavə məzuniyyət' });
  for (const g of emp.extraLeaveGrants || []) {
    if ((g.from || '0000') <= wy.start && (!g.to || g.to >= wy.start)) comps.push({ type: g.type || 'other', days: Number(g.days) || 0, source: g.note || g.type, legalRef: g.legalRef || '' });
  }
  for (const a of ctx.adjustments || []) if (a.workYearStart === wy.start) comps.push({ type: 'adjustment', days: Number(a.days) || 0, source: a.reason || 'HR düzəlişi', legalRef: a.docRef || '', adjustmentId: a.id });
  return comps;
}

/**
 * Balansın tam hesablanması.
 * consumers: [{id, kind:'order'|'request', ref, startDate, leaveDays, status, createdAt, fixedDeductions?}]
 */
export function computeBalance({ emp, today, horizon, consumers = [], ctx = {} }) {
  const order = ctx.deductionOrder || DEFAULT_DEDUCTION_ORDER;
  const until = horizon && horizon > today ? horizon : today;
  const lastStart = consumers.reduce((m, c) => (c.startDate > m ? c.startDate : m), until);
  const wys = workYearsFor(emp.hireDate, lastStart).map((wy) => {
    const components = entitlementComponents(emp, wy, ctx);
    const rem = {};
    for (const c of components) rem[c.type] = (rem[c.type] || 0) + c.days;
    // mənfi düzəlişlər digər komponentlərdən çıxılır (sondan əvvələ)
    if ((rem.adjustment || 0) < 0) {
      let neg = -rem.adjustment; rem.adjustment = 0;
      for (const t of [...order].reverse()) { if (!rem[t] || neg <= 0) continue; const x = Math.min(rem[t], neg); rem[t] -= x; neg -= x; }
    }
    const entitlement = components.reduce((s, c) => s + c.days, 0);
    return { ...wy, components, entitlement, rem, used: 0, reserved: 0, pending: 0, consumers: [] };
  });
  const byStart = Object.fromEntries(wys.map((w) => [w.start, w]));
  const results = {};
  const bucketOf = (c) => {
    if (c.kind === 'order') return c.startDate <= today ? 'used' : 'reserved';
    if (RESERVED_STATUSES.includes(c.status)) return 'reserved';
    return 'pending';
  };
  const apply = (c, wy, comp, days) => {
    wy.rem[comp] = (wy.rem[comp] || 0) - days;
    wy[bucketOf(c)] += days;
    wy.consumers.push({ id: c.id, kind: c.kind, ref: c.ref, startDate: c.startDate, component: comp, days, status: c.status, bucket: bucketOf(c) });
  };
  const fixed = consumers.filter((c) => c.fixedDeductions && c.fixedDeductions.length);
  const flex = consumers.filter((c) => !(c.fixedDeductions && c.fixedDeductions.length))
    .sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : (a.createdAt || '') < (b.createdAt || '') ? -1 : 1));
  for (const c of fixed) {
    results[c.id] = { allocations: [], shortfall: 0 };
    for (const d of c.fixedDeductions) {
      const wy = byStart[d.wyStart];
      if (!wy) { results[c.id].shortfall += d.days; continue; }
      apply(c, wy, d.component, d.days);
      results[c.id].allocations.push({ wyStart: wy.start, wyEnd: wy.end, component: d.component, days: d.days });
    }
  }
  for (const c of flex) {
    let need = c.leaveDays; const allocations = [];
    for (const wy of wys) {
      if (wy.start > c.startDate || need <= 0) continue;
      for (const comp of order) {
        const avail = wy.rem[comp] || 0; if (avail <= 0 || need <= 0) continue;
        const x = Math.min(avail, need); apply(c, wy, comp, x); need -= x;
        allocations.push({ wyStart: wy.start, wyEnd: wy.end, component: comp, days: x });
      }
    }
    results[c.id] = { allocations, shortfall: need };
  }
  for (const wy of wys) {
    wy.remaining = Object.values(wy.rem).reduce((s, v) => s + v, 0);
    wy.status = wy.end < today ? 'closed' : wy.start <= today ? 'current' : 'future';
    wy.remainingByKind = { esas: 0, elave: 0 };
    for (const [t, v] of Object.entries(wy.rem)) wy.remainingByKind[COMPONENT_LABELS[t]?.kind || 'elave'] += v;
  }
  const started = wys.filter((w) => w.status !== 'future');
  const cur = wys.find((w) => w.status === 'current');
  const current = started.reduce((s, w) => s + w.entitlement - w.used, 0);
  let dueToday = started.filter((w) => w.status === 'closed').reduce((s, w) => s + w.entitlement - w.used, 0);
  if (cur) {
    const len = diffDays(cur.start, cur.end) + 1; const el = diffDays(cur.start, today) + 1;
    dueToday += Math.floor((cur.entitlement * el / len) * 100) / 100 - cur.used;
  }
  const reserved = wys.reduce((s, w) => s + w.reserved, 0);
  const pending = wys.reduce((s, w) => s + w.pending, 0);
  const yearEnd = started.reduce((s, w) => s + w.remaining, 0);
  return {
    workYears: wys, results,
    totals: { dueToday: round2(dueToday), current, reserved, pending, yearEnd, available: yearEnd },
    currentWorkYear: cur || null,
  };
}

/** Plan faizi (təqvim ili üzrə) */
export function planCoverage(balance, consumers, year) {
  const y0 = `${year}-01-01`; const y1 = `${year}-12-31`;
  let base = 0;
  for (const wy of balance.workYears) {
    if (wy.start > y1) continue;
    const before = wy.consumers.filter((c) => c.startDate < y0).reduce((s, c) => s + c.days, 0);
    base += wy.entitlement - before;
  }
  const planned = consumers.filter((c) => c.startDate >= y0 && c.startDate <= y1).reduce((s, c) => s + c.leaveDays, 0);
  return { year, base, planned, pct: base > 0 ? Math.round((planned / base) * 1000) / 10 : 100 };
}

/** Sorğu/əmr → consumer */
export function toConsumers(requests, orders) {
  const out = [];
  for (const o of orders) {
    if (o.type !== 'grant' || o.status === 'cancelled') continue;
    out.push({ id: o.id, kind: 'order', ref: o.number, startDate: o.startDate, leaveDays: o.leaveDays, status: o.status, createdAt: o.createdAt, fixedDeductions: o.deductions });
  }
  for (const r of requests) {
    if (r.orderId) continue;
    if (![...PENDING_STATUSES, ...RESERVED_STATUSES].includes(r.status)) continue;
    out.push({ id: r.id, kind: 'request', ref: r.id, startDate: r.startDate, leaveDays: r.leaveDays, status: r.status, createdAt: r.createdAt });
  }
  return out;
}
