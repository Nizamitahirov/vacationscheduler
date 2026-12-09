// server/domain.js — domen məntiqi: kontekst, scope, balans, əmrlər, bildirişlər, audit
import crypto from 'crypto';
import { admin, loadAll, getDoc, HttpError, forbidden, notFound, bad, nowISO, newId, projectId } from './lib.js';
import { makeCalendar, SEED_CALENDARS } from '../shared/calendar.js';
import { computeBalance, toConsumers, planCoverage, workYearsFor } from '../shared/balance.js';
import { evaluateRequest, DEFAULT_SETTINGS } from '../shared/rules.js';
import { SEED_TAX_RULES } from '../shared/tax.js';
import { estimateVacationPay } from '../shared/pay.js';
import { todayBaku, addDays, diffDays, overlaps } from '../shared/dates.js';

export const ACTIVE_REQ = ['submitted', 'hr_review', 'manager_approval', 'approved', 'confirmed', 'ordered', 'in_progress', 'completed'];

/** "Bu gün": TODAY_OVERRIDE env (yalnız test/demo) və ya Bakı vaxtı */
export function today() { return process.env.TODAY_OVERRIDE || todayBaku(); }

// ---------- konfiqurasiya keşi ----------
let cfgCache = { at: 0, v: null };
export async function config(force = false) {
  if (!force && cfgCache.v && Date.now() - cfgCache.at < 30000) return cfgCache.v;
  const [settingsDoc, cals, taxes, positions, orgUnits, campaigns] = await Promise.all([
    getDoc('settings', 'vacation'), loadAll('calendar'), loadAll('taxRules'), loadAll('positions'), loadAll('orgUnits'), loadAll('campaigns'),
  ]);
  const settings = { ...DEFAULT_SETTINGS, ...(settingsDoc || {}) };
  delete settings.id;
  const calendars = {};
  for (const c of cals) calendars[c.id] = c;
  if (!cals.length) Object.assign(calendars, SEED_CALENDARS);
  const taxRules = {};
  for (const t of taxes) taxRules[t.id] = t;
  if (!taxes.length) Object.assign(taxRules, SEED_TAX_RULES);
  const cal = makeCalendar(calendars, { excludeFromLeaveTypes: settings.excludeFromLeaveTypes });
  cfgCache = { at: Date.now(), v: { settings, calendars, cal, taxRules, positions: Object.fromEntries(positions.map((p) => [p.id, p])), orgUnits, campaigns } };
  return cfgCache.v;
}
export function invalidateConfig() { cfgCache = { at: 0, v: null }; }

export function taxRulesFor(cfg, year) {
  const ys = Object.keys(cfg.taxRules).map(Number).sort();
  const y = ys.filter((x) => x <= year).pop() || ys[0];
  return cfg.taxRules[String(y)];
}

// ---------- işçilər ----------
let empCache = { at: 0, v: null };
export async function employees(force = false) {
  if (!force && empCache.v && Date.now() - empCache.at < 15000) return empCache.v;
  const list = await loadAll('employees');
  const map = Object.fromEntries(list.map((e) => [e.id, e]));
  empCache = { at: Date.now(), v: { list, map } };
  return empCache.v;
}
export function invalidateEmployees() { empCache = { at: 0, v: null }; }
export const fullName = (e) => (e ? `${e.lastName || ''} ${e.firstName || ''}`.trim() : '—');

export function subordinates(map, managerId) {
  const out = new Set(); const stack = [managerId];
  while (stack.length) { const m = stack.pop(); for (const e of Object.values(map)) if (e.lineManagerId === m && !out.has(e.id) && e.id !== managerId) { out.add(e.id); stack.push(e.id); } }
  return out;
}

// ---------- autentifikasiya ----------
export async function actorFromReq(req) {
  const h = req.headers.authorization || req.headers.Authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) throw new HttpError(401, 'Giriş tələb olunur');
  const { auth } = admin(); // konfiqurasiya xətası olduqda öz mesajı ilə (500) qayıdır
  let decoded;
  try { decoded = await auth.verifyIdToken(token); } catch (e) {
    const code = e.code || e.errorInfo?.code || '';
    console.error('verifyIdToken', code, e.message);
    if (/aud|project/i.test(e.message || '')) throw new HttpError(401, `Sessiya etibarsızdır: serverdəki service account başqa Firebase layihəsinə aiddir (${projectId()}). Vercel-də FIREBASE_SERVICE_ACCOUNT "vacationscheduluer" layihəsinin açarı olmalıdır.`);
    if (/expired/i.test(code + e.message)) throw new HttpError(401, 'Sessiyanın vaxtı bitib, yenidən daxil olun');
    throw new HttpError(401, `Sessiya etibarsızdır (${code || e.message}). Yenidən daxil olun.`);
  }
  const user = await getDoc('users', decoded.uid);
  if (!user || user.disabled) throw forbidden('Bu istifadəçi sistemdə qeydiyyatda deyil. HR Admin ilə əlaqə saxlayın.');
  const { map } = await employees();
  const subs = user.employeeId ? subordinates(map, user.employeeId) : new Set();
  const roles = new Set(user.roles || ['employee']);
  roles.add('employee');
  if (subs.size) roles.add('line_manager');
  // delegasiya: kimin əvəzedicisiyəm
  const t = today();
  const delegatedFrom = Object.values(map).filter((e) => e.delegateId === user.employeeId && (!e.delegateFrom || e.delegateFrom <= t) && (!e.delegateTo || e.delegateTo >= t)).map((e) => e.id);
  return { uid: decoded.uid, email: decoded.email, employeeId: user.employeeId, roles: [...roles], subs, delegatedFrom, employee: map[user.employeeId] || null };
}

export const has = (a, ...r) => r.some((x) => a.roles.includes(x));
export const isHr = (a) => has(a, 'hr', 'hr_admin');
export const seesAll = (a) => has(a, 'hr', 'hr_admin', 'viewer', 'payroll');

export function canSeeEmployee(a, empId) {
  if (a.employeeId === empId || seesAll(a)) return true;
  if (a.subs.has(empId)) return true;
  return false;
}
export function assertCanSee(a, empId) { if (!canSeeEmployee(a, empId)) throw forbidden(); }

/** Bu işçinin ərizəsini son təsdiq etmək hüququ */
export function isApprover(a, emp, map) {
  if (!emp) return false;
  if (a.employeeId === emp.id) return false;
  if (emp.lineManagerId && emp.lineManagerId !== emp.id) {
    if (a.employeeId === emp.lineManagerId) return true;
    if (a.delegatedFrom.includes(emp.lineManagerId)) return true;
    const lm = map[emp.lineManagerId];
    if (lm && lm.status === 'terminated' && a.subs.has(emp.id)) return true;
    return false;
  }
  return has(a, 'hr_admin');
}

// ---------- balans ----------
export function empCtx(emp, cfg, adjustments) {
  const pos = cfg.positions[emp.positionId] || {};
  return { baseDays: pos.baseLeaveDays ?? 21, positionExtraDays: pos.extraLeaveDays || 0, positionTitle: pos.titleAz, adjustments, seniorityRules: cfg.settings.seniorityRules, deductionOrder: cfg.settings.deductionOrder };
}

export async function employeeData(empId) {
  const [requests, orders, adjustments] = await Promise.all([
    loadAll('leaveRequests', [['employeeId', '==', empId]]),
    loadAll('orders', [['employeeId', '==', empId]]),
    loadAll('adjustments', [['employeeId', '==', empId]]),
  ]);
  return { requests, orders, adjustments };
}

export async function balanceFor(empId, opts = {}) {
  const cfg = await config(); const { map } = await employees();
  const emp = map[empId]; if (!emp) throw notFound('İşçi tapılmadı');
  const data = opts.data || await employeeData(empId);
  const t = today();
  const consumers = toConsumers(data.requests, data.orders);
  const bal = computeBalance({ emp, today: t, consumers, ctx: empCtx(emp, cfg, data.adjustments) });
  const year = opts.year || Number(t.slice(0, 4));
  const coverage = planCoverage(bal, consumers.filter((c) => c.kind === 'order' || c.status), year);
  return { emp, cfg, data, bal, coverage, consumers };
}

export function teamEntries(empId, map, allRequests) {
  const emp = map[empId];
  const peers = Object.values(map).filter((e) => e.status !== 'terminated' && e.id !== empId && emp.lineManagerId && e.lineManagerId === emp.lineManagerId);
  const ids = new Set(peers.map((p) => p.id));
  const team = allRequests.filter((r) => ids.has(r.employeeId) && ACTIVE_REQ.includes(r.status) && r.status !== 'completed')
    .map((r) => ({ employeeId: r.employeeId, name: fullName(map[r.employeeId]), startDate: r.startDate, endDate: r.endDate, status: r.status }));
  return { team, teamSize: peers.length + 1 };
}

export async function evaluate(empId, request, extra = {}) {
  const { emp, cfg, data } = await balanceFor(empId);
  const { map } = await employees();
  const all = await loadAll('leaveRequests', [['startDate', '>=', addDays(request.startDate || today(), -150)]]);
  const { team, teamSize } = teamEntries(empId, map, all);
  return evaluateRequest({
    cal: cfg.cal, settings: cfg.settings, emp, empCtx: empCtx(emp, cfg, data.adjustments), today: today(),
    request, myRequests: data.requests, myOrders: data.orders, team, teamSize, ...extra,
  });
}

// ---------- bildiriş, audit ----------
export async function notify(employeeIds, n) {
  const { db } = admin();
  const ids = [...new Set((Array.isArray(employeeIds) ? employeeIds : [employeeIds]).filter(Boolean))];
  const batch = db.batch(); let count = 0;
  for (const eid of ids) {
    const docId = n.dedupeKey ? crypto.createHash('sha1').update(`${eid}|${n.dedupeKey}`).digest('hex').slice(0, 24) : db.collection('notifications').doc().id;
    const ref = db.collection('notifications').doc(docId);
    if (n.dedupeKey) { const s = await ref.get(); if (s.exists) continue; }
    batch.set(ref, { employeeId: eid, code: n.code, title: n.title, body: n.body || '', link: n.link || '', severity: n.severity || 'info', createdAt: nowISO(), readAt: null });
    count++;
  }
  if (count) await batch.commit();
  return count;
}

export async function hrEmployeeIds() {
  const users = await loadAll('users');
  return users.filter((u) => (u.roles || []).some((r) => r === 'hr' || r === 'hr_admin')).map((u) => u.employeeId);
}
export async function roleEmployeeIds(role) {
  const users = await loadAll('users');
  return users.filter((u) => (u.roles || []).includes(role)).map((u) => u.employeeId);
}

export async function audit(actor, action, entity, entityId, before, after) {
  const { db } = admin();
  await db.collection('auditLog').add({ actorUid: actor?.uid || 'system', actorEmployeeId: actor?.employeeId || null, action, entity, entityId, before: before ?? null, after: after ?? null, at: nowISO() });
}

// ---------- əmrlər ----------
export async function nextOrderNumber(prefix = 'VAC') {
  const { db } = admin();
  const y = today().slice(0, 4);
  const ref = db.collection('counters').doc(`orders_${y}`);
  const n = await db.runTransaction(async (tx) => { const s = await tx.get(ref); const v = (s.exists ? s.data().value : 0) + 1; tx.set(ref, { value: v }); return v; });
  return `${prefix}-${y}-${String(n).padStart(4, '0')}`;
}

export async function createOrderForRequest(reqDoc, actor) {
  const { db } = admin();
  const { emp, cfg, data } = await balanceFor(reqDoc.employeeId);
  if (reqDoc.orderId) throw bad('Bu ərizə üçün əmr artıq var');
  // balansı yenidən yoxla (ərizənin özü consumer kimi daxildir)
  const consumers = toConsumers(data.requests, data.orders);
  const bal = computeBalance({ emp, today: today(), consumers, ctx: empCtx(emp, cfg, data.adjustments) });
  const res = bal.results[reqDoc.id];
  if (!res || res.shortfall > 0) {
    await notify(await hrEmployeeIds(), { code: 'N-09', severity: 'error', title: `Əmr yaradılmadı: ${fullName(emp)}`, body: `Balans kifayət etmir (${res ? res.shortfall : '?'} gün). Ərizə: ${reqDoc.startDate}`, link: `#/request/${reqDoc.id}`, dedupeKey: `order-fail:${reqDoc.id}` });
    throw bad(`BR-03: balans kifayət etmir — əmr yaradılmadı`);
  }
  const number = await nextOrderNumber();
  const pos = cfg.positions[emp.positionId] || {};
  const ou = cfg.orgUnits.find((o) => o.id === emp.orgUnitId);
  let estimatedGross = null;
  try {
    const hist = await loadAll('payrollHistory', [['employeeId', '==', emp.id]]);
    estimatedGross = estimateVacationPay({ history: hist, leaveStart: reqDoc.startDate, leaveDays: reqDoc.leaveDays, monthlyGross: emp.monthlyGross, avgDaysInMonth: cfg.settings.avgDaysInMonth }).gross;
  } catch (e) { /* ignore */ }
  const id = newId('orders');
  const order = {
    number, date: today(), type: 'grant', employeeId: emp.id, requestId: reqDoc.id,
    startDate: reqDoc.startDate, endDate: reqDoc.endDate, returnDate: reqDoc.returnDate, leaveDays: reqDoc.leaveDays, calendarDays: reqDoc.calendarDays,
    deductions: res.allocations, payoutOption: reqDoc.payoutOption || 'before_leave', estimatedGross,
    status: 'pending_signature', source: actor ? 'manual' : 'system', signatures: {},
    employeeSnapshot: { fullName: fullName(emp), patronymic: emp.patronymic || '', tabelNo: emp.tabelNo || '', position: pos.titleAz || '', orgUnit: ou ? ou.nameAz : '' },
    createdAt: nowISO(), createdBy: actor?.uid || 'system',
  };
  await db.collection('orders').doc(id).set(order);
  await db.collection('leaveRequests').doc(reqDoc.id).update({ status: 'ordered', orderId: id, orderNumber: number, updatedAt: nowISO(), history: [...(reqDoc.history || []), { action: 'ordered', by: actor?.uid || 'system', at: nowISO(), comment: number }] });
  await notify([emp.id, ...(await hrEmployeeIds())], { code: 'N-09', title: `Əmr hazırlandı: ${number}`, body: `${fullName(emp)} — ${reqDoc.startDate} – ${reqDoc.endDate}. İmza gözləyir.`, link: `#/order/${id}`, dedupeKey: `order-created:${id}` });
  await audit(actor, 'order.create', 'orders', id, null, { number, requestId: reqDoc.id });
  return { id, ...order };
}

export { workYearsFor, overlaps, diffDays, addDays };
