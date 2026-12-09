// shared/rules.js — Biznes qaydaları (BR-xx). Klient və server eyni funksiyanı istifadə edir.
import { addDays, addMonths, overlaps, eachDay, isValidISO } from './dates.js';
import { computeBalance, toConsumers } from './balance.js';

export const DEFAULT_SETTINGS = {
  planCoverageLimitPct: 75,
  coverageReminderEveryDays: 7,
  reminderDaysBefore: [14, 7],
  escalationDaysBefore: 6,
  orderLeadDays: 5,
  minLeadDays: 5,
  firstLeaveAfterMonths: 6,
  minPartDays: 14,
  maxConcurrentPct: 30,
  maxConcurrentCount: 0,
  teamDefinition: 'lineManager',
  approvalChain: ['hr', 'line_manager'],
  deductionOrder: ['base', 'position_extra', 'seniority', 'social', 'collective', 'other', 'adjustment'],
  excludeFromLeaveTypes: ['holiday', 'mourning', 'nonworking_transfer'],
  seniorityRules: [{ minYears: 5, days: 2 }, { minYears: 10, days: 4 }, { minYears: 15, days: 6 }],
  avgDaysInMonth: 30.4,
  carryOverAlertYears: 2,
  requireConfirmationForOrder: false,
  showPayOnOrder: true,
  companyName: 'Şirkət MMC',
  orderSignerTitle: 'Direktor',
};

const R = (code, level, message, params = {}) => ({ code, level, message, params });

/** Ölçüsü işçi sayı qədər olan iş günü sayğacı: today-dən sonra n iş günü */
export function addWorkingDays(cal, from, n) { let d = from; let k = 0; while (k < n) { d = addDays(d, 1); if (cal.isWorkingDay(d)) k++; } return d; }

/**
 * Ərizəni qiymətləndir.
 * ctx: { cal, settings, emp, empCtx (balance ctx), today, request:{id,startDate,leaveDays,status,urgent,override}, myRequests, myOrders, team: [{employeeId, name, startDate, endDate, status}], teamSize, isHrActor }
 * Nəticə: { endDate, returnDate, calendarDays, excluded, results[], allocations[], balance, conflicts[], maxConcurrent }
 */
export function evaluateRequest(ctx) {
  const { cal, settings: s0, emp, today, request: rq } = ctx;
  const s = { ...DEFAULT_SETTINGS, ...(s0 || {}) };
  const results = [];
  if (!isValidISO(rq.startDate)) return { results: [R('BR-05', 'error', 'Başlama tarixi düzgün deyil')] };
  const leaveDays = Math.floor(Number(rq.leaveDays));
  if (!(leaveDays >= 1 && leaveDays <= 120)) return { results: [R('BR-05', 'error', 'Məzuniyyət günlərinin sayı 1–120 arasında olmalıdır')] };
  const endDate = cal.endDateFor(rq.startDate, leaveDays);
  const returnDate = cal.nextWorkingDay(addDays(endDate, 1));
  const excluded = cal.excludedBetween(rq.startDate, endDate);
  const calendarDays = excluded.length + leaveDays;

  // BR-02
  if (!cal.isWorkingDay(rq.startDate)) {
    const i = cal.info(rq.startDate);
    results.push(R('BR-02', 'error', `Məzuniyyət qeyri-iş günündən başlaya bilməz (${rq.startDate}${i ? ' — ' + i.nameAz : ' — həftəsonu'}). Ən yaxın iş günü: ${cal.nextWorkingDay(rq.startDate)}`));
  }
  // BR-04
  const own = (ctx.myRequests || []).filter((r) => r.id !== rq.id && !['draft', 'cancelled', 'rejected', 'superseded', 'returned'].includes(r.status) && r.id !== rq.supersedesId);
  for (const r of own) if (overlaps(rq.startDate, endDate, r.startDate, r.endDate)) results.push(R('BR-04', 'error', `Sizin digər məzuniyyətinizlə üst-üstə düşür (${r.startDate} – ${r.endDate})`));
  // BR-10
  const firstAllowed = addMonths(emp.hireDate, s.firstLeaveAfterMonths);
  if (rq.startDate < firstAllowed) results.push(R('BR-10', rq.override ? 'warning' : 'error', `İlk məzuniyyət işə qəbuldan ${s.firstLeaveAfterMonths} ay sonra (${firstAllowed}) mümkündür${rq.override ? ' — HR istisnası tətbiq edilib' : ''}`));
  // BR-11
  if (today && !['completed'].includes(rq.status)) {
    const minStart = addWorkingDays(cal, today, s.minLeadDays);
    if (rq.startDate < minStart && !rq.historical) results.push(R('BR-11', rq.urgent ? 'warning' : 'error', `Başlama tarixi ən tezi ${minStart} ola bilər (əmrin vaxtında hazırlanması üçün ${s.minLeadDays} iş günü)${rq.urgent ? ' — təcili (HR istisnası)' : ''}`));
  }
  // Balans (BR-03, BR-06)
  const reqs = (ctx.myRequests || []).filter((r) => r.id !== rq.id && r.id !== rq.supersedesId);
  const consumers = toConsumers(reqs, ctx.myOrders || []);
  const me = { id: rq.id || '__new__', kind: 'request', ref: 'yeni', startDate: rq.startDate, leaveDays, status: 'submitted', createdAt: '9999' };
  consumers.push(me);
  const balance = computeBalance({ emp, today, consumers, ctx: { ...ctx.empCtx, seniorityRules: s.seniorityRules, deductionOrder: s.deductionOrder } });
  const mine = balance.results[me.id];
  if (mine.shortfall > 0) results.push(R('BR-03', 'error', `Balans kifayət etmir: ${mine.shortfall} gün çatışmır. Balans mənfiyə düşə bilməz.`, { shortfall: mine.shortfall }));
  // BR-01 — hər iş ilində ən azı bir hissə ≥ 14 gün
  const primary = mine.allocations[0];
  if (primary) {
    const wy = balance.workYears.find((w) => w.start === primary.wyStart);
    if (wy && wy.entitlement >= s.minPartDays) {
      const partsByConsumer = {};
      for (const c of wy.consumers) partsByConsumer[c.id] = { start: c.startDate, total: 0 };
      // hissənin ölçüsü = ərizənin tam günləri
      const all = [...consumers];
      const hasLong = all.some((c) => partsByConsumer[c.id] && c.leaveDays >= s.minPartDays);
      if (!hasLong) {
        if (wy.remaining < s.minPartDays) results.push(R('BR-01', 'error', `${wy.start} – ${wy.end} iş ili üzrə hissələrdən biri ən azı ${s.minPartDays} təqvim günü olmalıdır. Bu ərizədən sonra həmin iş ilində ${wy.remaining} gün qalır — ${s.minPartDays} günlük hissə mümkün olmayacaq.`));
        else results.push(R('BR-01', 'warning', `Xatırlatma: ${wy.start} – ${wy.end} iş ili üzrə ən azı bir hissə ${s.minPartDays} gün olmalıdır (qalıq: ${wy.remaining} gün).`));
      }
    }
  }
  // BR-08 — komanda toqquşmaları
  const conflicts = (ctx.team || []).filter((t) => t.employeeId !== emp.id && overlaps(rq.startDate, endDate, t.startDate, t.endDate));
  let maxConcurrent = 0;
  if (conflicts.length) {
    eachDay(rq.startDate, endDate, (d) => { const n = 1 + conflicts.filter((t) => t.startDate <= d && d <= t.endDate).length; if (n > maxConcurrent) maxConcurrent = n; });
    const size = Math.max(1, ctx.teamSize || 1);
    const pct = (maxConcurrent / size) * 100;
    const overPct = s.maxConcurrentPct && pct > s.maxConcurrentPct;
    const overCnt = s.maxConcurrentCount && maxConcurrent > s.maxConcurrentCount;
    const names = [...new Set(conflicts.map((c) => c.name))].join(', ');
    results.push(R('BR-08', overPct || overCnt ? 'warning' : 'info', `Komandada eyni tarixlərdə başqa məzuniyyət var: ${names}. Eyni gündə maksimum ${maxConcurrent}/${size} nəfər (${Math.round(pct)}%)${overPct || overCnt ? ' — limit aşılır' : ''}.`, { maxConcurrent, teamSize: size }));
  } else maxConcurrent = 1;

  return { leaveDays, endDate, returnDate, calendarDays, excluded, results, allocations: mine.allocations, balance: balance.totals, conflicts, maxConcurrent, ok: !results.some((r) => r.level === 'error') };
}
