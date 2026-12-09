// shared/pay.js — təxmini məzuniyyət haqqı (orta aylıq əmək haqqı / 30.4 × gün)
import { round2 } from './dates.js';
import { grossToNet } from './tax.js';

/** history: [{month:'YYYY-MM', gross, includedInAverage?}] ; leaveStart: 'YYYY-MM-DD' */
export function averageEarnings(history, leaveStart, fallbackMonthly) {
  const ym = leaveStart.slice(0, 7);
  const months = (history || []).filter((h) => h.month < ym && h.includedInAverage !== false).sort((a, b) => (a.month < b.month ? 1 : -1)).slice(0, 12);
  if (!months.length) return { avgMonthly: round2(Number(fallbackMonthly) || 0), months: 0, total: 0, fallback: true };
  const total = months.reduce((s, m) => s + Number(m.gross || 0), 0);
  return { avgMonthly: round2(total / months.length), months: months.length, total: round2(total), fallback: false, from: months[months.length - 1].month, to: months[0].month };
}

export function estimateVacationPay({ history, leaveStart, leaveDays, monthlyGross, avgDaysInMonth = 30.4, taxRules, payoutOption = 'before_leave' }) {
  const avg = averageEarnings(history, leaveStart, monthlyGross);
  const avgDaily = round2(avg.avgMonthly / avgDaysInMonth);
  const gross = round2((avg.avgMonthly / avgDaysInMonth) * leaveDays);
  const out = { ...avg, avgDaily, leaveDays, gross, payoutOption };
  if (taxRules) {
    // sadələşdirilmiş: məzuniyyət haqqı ayın maaşına əlavə edilir → artım fərqi
    const salary = Number(monthlyGross) || avg.avgMonthly;
    const withLeave = grossToNet(salary + gross, taxRules);
    const salaryOnly = grossToNet(salary, taxRules);
    out.netEstimate = round2(withLeave.net - salaryOnly.net);
    out.combined = { salaryNet: salaryOnly.net, totalNet: withLeave.net, totalGross: round2(salary + gross) };
  }
  return out;
}
