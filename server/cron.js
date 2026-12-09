// server/cron.js — gündəlik iş: xatırlatmalar, T−5 avtomatik əmr, status keçidləri, plan faizi, köhnə qalıq
import { admin, loadAll, nowISO } from './lib.js';
import { config, employees, notify, hrEmployeeIds, roleEmployeeIds, createOrderForRequest, fullName, empCtx } from './domain.js';
import { computeBalance, toConsumers } from '../shared/balance.js';
import { addDays, diffDays } from '../shared/dates.js';

export async function runDaily(t) {
  const { db } = admin();
  const cfg = await config(true); const s = cfg.settings; const cal = cfg.cal;
  const { list, map } = await employees(true);
  const [reqs, orders, adjs] = await Promise.all([loadAll('leaveRequests'), loadAll('orders'), loadAll('adjustments')]);
  const log = { date: t, reminders: 0, escalations: 0, ordersCreated: 0, orderErrors: [], started: 0, completed: 0, coverageReminders: 0, oldBalance: 0, calendarAlerts: 0 };
  const hr = await hrEmployeeIds();

  // 1) xatırlatmalar, eskalasiya, avtomatik əmr
  for (const x of reqs.filter((r) => ['approved', 'confirmed'].includes(r.status))) {
    const emp = map[x.employeeId]; if (!emp) continue;
    const until = diffDays(t, x.startDate);
    const link = `#/request/${x.id}`;
    for (const d of s.reminderDaysBefore || []) {
      if (until <= d && until > 0) {
        log.reminders += await notify([x.employeeId, emp.lineManagerId], { code: 'N-07', severity: 'warning', title: `Vaxtı çatıb — ${x.startDate} tarixində məzuniyyətə çıxmalısınız`, body: `${fullName(emp)}: ${x.startDate} – ${x.endDate} (${x.leaveDays} gün). İşə çıxma: ${x.returnDate}. Zəhmət olmasa təsdiq edin və ya tarixi dəyişin.`, link, dedupeKey: `N-07:${x.id}:${x.startDate}:T-${d}` });
      }
    }
    if (x.status === 'approved' && until <= s.escalationDaysBefore && until > 0) {
      log.escalations += await notify([...hr, emp.lineManagerId], { code: 'N-08', severity: 'warning', title: `Cavab yoxdur: ${fullName(emp)} məzuniyyəti təsdiqləməyib`, body: `${x.startDate} – ${x.endDate}`, link, dedupeKey: `N-08:${x.id}:${x.startDate}` });
    }
    let gen = cal.prevWorkingDay(addDays(x.startDate, -s.orderLeadDays));
    if (t >= gen && !x.orderId) {
      if (s.requireConfirmationForOrder && x.status !== 'confirmed') {
        await notify(hr, { code: 'N-09', severity: 'warning', title: `Əmr gözləyir (əməkdaş təsdiqi yoxdur): ${fullName(emp)}`, body: `${x.startDate}`, link, dedupeKey: `N-09-wait:${x.id}` });
        continue;
      }
      try { await createOrderForRequest(x, null); log.ordersCreated++; } catch (e) { log.orderErrors.push({ requestId: x.id, error: e.message }); }
    }
  }

  // 2) status keçidləri
  const fresh = await loadAll('leaveRequests');
  for (const x of fresh.filter((r) => ['ordered', 'in_progress'].includes(r.status))) {
    const emp = map[x.employeeId];
    if (x.endDate < t) {
      await db.collection('leaveRequests').doc(x.id).update({ status: 'completed', updatedAt: nowISO() });
      if (x.orderId) await db.collection('orders').doc(x.orderId).update({ executed: true });
      log.completed++;
      await notify([x.employeeId, emp?.lineManagerId], { code: 'N-11', title: `Məzuniyyət bitdi: ${fullName(emp)}`, body: `İşə çıxma tarixi: ${x.returnDate}`, link: `#/request/${x.id}`, dedupeKey: `N-11-end:${x.id}` });
    } else if (x.startDate <= t && x.status === 'ordered') {
      await db.collection('leaveRequests').doc(x.id).update({ status: 'in_progress', updatedAt: nowISO() });
      log.started++;
      await notify([x.employeeId, emp?.lineManagerId], { code: 'N-11', title: `Məzuniyyət başladı: ${fullName(emp)}`, body: `${x.startDate} – ${x.endDate}. İşə çıxma: ${x.returnDate}`, link: `#/request/${x.id}`, dedupeKey: `N-11-start:${x.id}` });
    }
  }

  // 3) plan faizi xatırlatmaları
  for (const c of cfg.campaigns.filter((c) => c.status === 'open' && c.opensAt <= t && c.closesAt >= addDays(t, -30))) {
    const limit = c.coverageLimitPct ?? s.planCoverageLimitPct; if (!limit) continue;
    const dayNo = diffDays(c.opensAt, t);
    const lastDays = diffDays(t, c.closesAt) <= 3;
    if (dayNo % (s.coverageReminderEveryDays || 7) !== 0 && !lastDays && t <= c.closesAt) continue;
    for (const e of list.filter((e) => e.status !== 'terminated')) {
      const rq = fresh.filter((r) => r.employeeId === e.id); const od = orders.filter((o) => o.employeeId === e.id);
      const consumers = toConsumers(rq, od);
      const bal = computeBalance({ emp: e, today: t, consumers, ctx: empCtx(e, cfg, adjs.filter((a) => a.employeeId === e.id)) });
      const y0 = `${c.year}-01-01`, y1 = `${c.year}-12-31`;
      let base = 0; for (const wy of bal.workYears) { if (wy.start > y1) continue; base += wy.entitlement - wy.consumers.filter((k) => k.startDate < y0).reduce((q, k) => q + k.days, 0); }
      const planned = consumers.filter((k) => k.startDate >= y0 && k.startDate <= y1).reduce((q, k) => q + k.leaveDays, 0);
      const pct = base > 0 ? Math.round(planned / base * 1000) / 10 : 100;
      if (pct < limit) {
        const to = lastDays ? [e.id, e.lineManagerId] : [e.id];
        log.coverageReminders += await notify(to, { code: 'N-02', severity: 'warning', title: `${c.year} planı: ${pct}% planlaşdırılıb (limit ${limit}%)`, body: `${fullName(e)}: ${planned} / ${base} gün. Son tarix: ${c.closesAt}.`, link: '#/scheduler', dedupeKey: `N-02:${e.id}:${c.year}:${t}` });
      }
    }
  }

  // 4) köhnə qalıq (ayın 1-i)
  if (t.endsWith('-01')) {
    for (const e of list.filter((e) => e.status !== 'terminated')) {
      const consumers = toConsumers(fresh.filter((r) => r.employeeId === e.id), orders.filter((o) => o.employeeId === e.id));
      const bal = computeBalance({ emp: e, today: t, consumers, ctx: empCtx(e, cfg, adjs.filter((a) => a.employeeId === e.id)) });
      const old = bal.workYears.filter((w) => w.status === 'closed' && w.remaining > 0 && diffDays(w.end, t) > 365 * ((s.carryOverAlertYears || 2) - 1));
      if (old.length) log.oldBalance += await notify([e.id, ...hr], { code: 'N-12', severity: 'warning', title: `İstifadə olunmamış köhnə məzuniyyət: ${fullName(e)}`, body: old.map((w) => `${w.start} – ${w.end}: ${w.remaining} gün`).join('; '), link: '#/explain', dedupeKey: `N-12:${e.id}:${t.slice(0, 7)}` });
    }
  }

  // 5) növbəti ilin təqvimi
  const ny = String(Number(t.slice(0, 4)) + 1);
  if (t.slice(5) >= '10-01' && (!cfg.calendars[ny] || !cfg.calendars[ny].verified)) {
    log.calendarAlerts += await notify(await roleEmployeeIds('hr_admin'), { code: 'N-14', severity: 'warning', title: `${ny} istehsalat təqvimi ${cfg.calendars[ny] ? 'təsdiqlənməyib' : 'yoxdur'}`, body: 'Nazirlər Kabinetinin qərarına uyğun yoxlayın və "Təsdiqlənib" qeyd edin.', link: '#/calendar', dedupeKey: `N-14:${ny}:${t.slice(0, 7)}-${Math.ceil(Number(t.slice(8)) / 7)}` });
  }

  await db.collection('cronRuns').doc(t).set({ ...log, at: nowISO() });
  return log;
}
