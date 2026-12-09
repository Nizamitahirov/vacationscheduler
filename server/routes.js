// server/routes.js — bütün API marşrutları (tək Vercel funksiyası: api/router.js)
import crypto from 'crypto';
import { admin, loadAll, getDoc, send, readBody, HttpError, bad, forbidden, notFound, nowISO, newId, projectId } from './lib.js';
import {
  config, invalidateConfig, employees, invalidateEmployees, actorFromReq, has, isHr, seesAll, canSeeEmployee, assertCanSee, isApprover,
  balanceFor, evaluate, notify, audit, createOrderForRequest, nextOrderNumber, hrEmployeeIds, roleEmployeeIds, fullName, today, taxRulesFor, ACTIVE_REQ, empCtx,
} from './domain.js';
import { transition, availableActions, STATUS_LABELS } from '../shared/workflow.js';
import { grossToNet, netToGross } from '../shared/tax.js';
import { estimateVacationPay } from '../shared/pay.js';
import { computeBalance, toConsumers, workYearsFor, COMPONENT_LABELS } from '../shared/balance.js';
import { isValidISO, overlaps, addDays } from '../shared/dates.js';
import { runDaily } from './cron.js';
import { chatAuth, chat } from './chat.js';

const routes = [];
const r = (method, path, fn, opts = {}) => {
  const keys = []; const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, fn, opts });
};

export async function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://x');
    let path = url.pathname.replace(/^\/api/, '') || '/';
    if (url.searchParams.get('__path')) path = '/' + url.searchParams.get('__path');
    for (const rt of routes) {
      if (rt.method !== req.method) continue;
      const m = path.match(rt.re); if (!m) continue;
      const params = Object.fromEntries(rt.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? await readBody(req) : {};
      const actor = rt.opts.public ? null : await actorFromReq(req);
      const out = await rt.fn({ req, res, params, query: Object.fromEntries(url.searchParams), body, actor });
      if (out === undefined) return; // cavab artıq göndərilib
      return send(res, 200, out);
    }
    return send(res, 404, { error: 'Marşrut tapılmadı: ' + req.method + ' ' + path });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status >= 500) console.error(e);
    return send(res, status, { error: e.message || 'Server xətası', ...(e.extra || {}) });
  }
}

const requireRole = (a, ...roles) => { if (!has(a, ...roles)) throw forbidden(); };
const pub = (e) => e && ({ id: e.id, firstName: e.firstName, lastName: e.lastName, patronymic: e.patronymic, positionId: e.positionId, orgUnitId: e.orgUnitId, lineManagerId: e.lineManagerId, status: e.status, email: e.email });

// ---------- sessiya / bootstrap ----------
r('GET', '/health', async () => {
  const env = Object.fromEntries(['FIREBASE_SERVICE_ACCOUNT', 'GROQ_API_KEY', 'CHATBOT_PASSWORD', 'CHATBOT_TOKEN_SECRET', 'CRON_SECRET'].map((k) => [k, !!process.env[k]]));
  const out = { ok: true, today: today(), env, firebase: null };
  try {
    const { db } = admin(); out.firebase = { projectId: projectId(), expectedProjectId: 'vacationscheduluer' };
    const s = await db.collection('settings').doc('vacation').get(); out.firebase.firestore = s.exists ? 'ok' : 'qoşuldu, amma seed data yoxdur';
    if (projectId() !== 'vacationscheduluer') { out.ok = false; out.firebase.error = 'Service account başqa layihəyə aiddir'; }
  } catch (e) { out.ok = false; out.firebase = { error: e.message }; }
  return out;
}, { public: true });

r('GET', '/me', async ({ actor }) => {
  const cfg = await config(); const { list, map } = await employees();
  const unread = (await loadAll('notifications', [['employeeId', '==', actor.employeeId]])).filter((n) => !n.readAt).length;
  return {
    uid: actor.uid, email: actor.email, employeeId: actor.employeeId, roles: actor.roles, employee: actor.employee,
    subordinates: [...actor.subs], delegatedFrom: actor.delegatedFrom, unread, today: today(),
    settings: cfg.settings, calendars: cfg.calendars, positions: cfg.positions, orgUnits: cfg.orgUnits, campaigns: cfg.campaigns,
    directory: list.filter((e) => e.status !== 'terminated').map(pub),
    taxYears: Object.keys(cfg.taxRules),
  };
});

// ---------- balans ----------
r('GET', '/balance/:empId', async ({ actor, params, query }) => {
  assertCanSee(actor, params.empId);
  const { emp, bal, coverage, data, cfg } = await balanceFor(params.empId, { year: query.year ? Number(query.year) : undefined });
  const limit = cfg.settings.planCoverageLimitPct;
  return {
    employee: emp, totals: bal.totals, coverage: { ...coverage, limit, ok: !limit || coverage.pct >= limit },
    workYears: bal.workYears.map((w) => ({ start: w.start, end: w.end, status: w.status, components: w.components, entitlement: w.entitlement, used: w.used, reserved: w.reserved, pending: w.pending, remaining: w.remaining, remainingByKind: w.remainingByKind, consumers: w.consumers })),
    requests: data.requests.sort((a, b) => (a.startDate < b.startDate ? 1 : -1)),
    orders: data.orders.sort((a, b) => (a.date < b.date ? 1 : -1)),
    adjustments: data.adjustments,
    position: cfg.positions[emp.positionId] || null,
    componentLabels: COMPONENT_LABELS,
  };
});

// ---------- önizləmə / ərizələr ----------
r('POST', '/preview', async ({ actor, body }) => {
  const empId = body.employeeId || actor.employeeId; assertCanSee(actor, empId);
  const ev = await evaluate(empId, { id: body.id, startDate: body.startDate, leaveDays: body.leaveDays, urgent: !!body.urgent, override: !!body.override, supersedesId: body.supersedesId });
  let pay = null;
  if (ev.endDate) {
    const cfg = await config(); const { map } = await employees();
    const hist = (empId === actor.employeeId || has(actor, 'hr', 'hr_admin', 'payroll')) ? await loadAll('payrollHistory', [['employeeId', '==', empId]]) : null;
    if (hist) pay = estimateVacationPay({ history: hist, leaveStart: body.startDate, leaveDays: ev.leaveDays, monthlyGross: map[empId].monthlyGross, avgDaysInMonth: cfg.settings.avgDaysInMonth, taxRules: taxRulesFor(cfg, Number(body.startDate.slice(0, 4))), payoutOption: body.payoutOption });
  }
  return { ...ev, pay };
});

async function loadReq(id) { const d = await getDoc('leaveRequests', id); if (!d) throw notFound('Ərizə tapılmadı'); return d; }

r('POST', '/requests', async ({ actor, body }) => {
  const { db } = admin();
  const empId = body.employeeId || actor.employeeId;
  if (empId !== actor.employeeId && !isHr(actor)) throw forbidden('Başqası adından ərizəni yalnız HR yarada bilər');
  const { map } = await employees(); if (!map[empId]) throw notFound('İşçi tapılmadı');
  if (!isValidISO(body.startDate)) throw bad('Başlama tarixi səhvdir');
  if (!['before_leave', 'with_salary'].includes(body.payoutOption || 'before_leave')) throw bad('Ödəniş variantı səhvdir');
  let existing = null;
  if (body.id) { existing = await loadReq(body.id); if (!['draft', 'returned'].includes(existing.status)) throw bad('Yalnız qaralama və ya qaytarılmış ərizə redaktə olunur'); if (existing.employeeId !== actor.employeeId && !isHr(actor)) throw forbidden(); }
  const urgent = isHr(actor) ? !!body.urgent : !!existing?.urgent;
  const override = isHr(actor) ? !!body.override : !!existing?.override;
  const id = existing ? existing.id : newId('leaveRequests');
  const ev = await evaluate(empId, { id, startDate: body.startDate, leaveDays: body.leaveDays, urgent, override, supersedesId: body.supersedesId || existing?.supersedesId });
  if (!ev.endDate) throw bad(ev.results?.[0]?.message || 'Səhv məlumat', { results: ev.results });
  if ((body.payoutOption === 'with_salary') && !body.consentSignature && !existing?.consentSignatureId) throw bad('“Ay sonu maaşla” variantı üçün razılıq imzası tələb olunur');
  const emp = map[empId];
  const doc = {
    employeeId: empId, lineManagerId: emp.lineManagerId || null, orgUnitId: emp.orgUnitId || null, type: 'annual',
    startDate: body.startDate, leaveDays: ev.leaveDays, endDate: ev.endDate, returnDate: ev.returnDate, calendarDays: ev.calendarDays,
    payoutOption: body.payoutOption || 'before_leave', comment: String(body.comment || '').slice(0, 1000), urgent, override,
    supersedesId: body.supersedesId || existing?.supersedesId || null, planYear: Number(body.startDate.slice(0, 4)),
    ruleResults: ev.results, conflicts: ev.conflicts, deductionsPreview: ev.allocations,
    status: existing ? existing.status : 'draft', updatedAt: nowISO(), updatedBy: actor.uid,
  };
  if (!existing) Object.assign(doc, { createdAt: nowISO(), createdBy: actor.uid, history: [{ action: 'create', by: actor.uid, byName: fullName(actor.employee), at: nowISO() }] });
  if (body.consentSignature) {
    const sid = await saveSignature(actor, 'request-consent', id, body.consentSignature, `${empId}|${body.startDate}|${ev.leaveDays}|with_salary`);
    doc.consentSignatureId = sid;
  }
  await db.collection('leaveRequests').doc(id).set(doc, { merge: true });
  let saved = { id, ...(existing || {}), ...doc };
  if (body.submit) saved = await doAction(actor, saved, 'submit', body.comment);
  return { request: saved, evaluation: ev };
});

r('GET', '/requests', async ({ actor, query }) => {
  const { map } = await employees();
  let list;
  if (query.scope === 'mine') list = await loadAll('leaveRequests', [['employeeId', '==', actor.employeeId]]);
  else {
    list = await loadAll('leaveRequests');
    list = list.filter((x) => canSeeEmployee(actor, x.employeeId));
    if (query.scope === 'approvals') {
      list = list.filter((x) => (x.status === 'hr_review' && isHr(actor) && x.employeeId !== actor.employeeId) || (x.status === 'manager_approval' && (isApprover(actor, map[x.employeeId], map) || (has(actor, 'hr_admin') && !map[x.employeeId]?.lineManagerId))));
    }
  }
  if (query.year) list = list.filter((x) => String(x.planYear) === String(query.year) || x.startDate.startsWith(query.year));
  if (query.status) list = list.filter((x) => x.status === query.status);
  return list.sort((a, b) => (a.startDate < b.startDate ? -1 : 1)).map((x) => ({ ...x, employeeName: fullName(map[x.employeeId]) }));
});

r('GET', '/requests/:id', async ({ actor, params }) => {
  const x = await loadReq(params.id); assertCanSee(actor, x.employeeId);
  const cfg = await config(); const { map } = await employees();
  const actions = availableActions(x, actor, { approvalChain: cfg.settings.approvalChain, isApprover: isApprover(actor, map[x.employeeId], map) });
  if (x.status === 'approved' || x.status === 'confirmed') { if (x.employeeId === actor.employeeId) actions.push('reschedule'); if (isHr(actor)) actions.push('order'); }
  if (['ordered', 'in_progress'].includes(x.status) && isHr(actor)) actions.push('cancel');
  return { request: { ...x, employeeName: fullName(map[x.employeeId]) }, actions: [...new Set(actions)], employee: pub(map[x.employeeId]), lineManager: pub(map[map[x.employeeId]?.lineManagerId]) };
});

async function doAction(actor, x, action, comment) {
  const { db } = admin(); const cfg = await config(); const { map } = await employees();
  const emp = map[x.employeeId];
  const t = transition(x, action, actor, { approvalChain: cfg.settings.approvalChain, isApprover: isApprover(actor, emp, map), comment });
  if (t.error) throw bad(t.error);
  if (['submit', 'approve'].includes(action)) {
    const ev = await evaluate(x.employeeId, { id: x.id, startDate: x.startDate, leaveDays: x.leaveDays, urgent: x.urgent, override: x.override, supersedesId: x.supersedesId });
    const errs = ev.results.filter((q) => q.level === 'error');
    if (errs.length) throw bad('Qaydalar pozulur: ' + errs.map((e) => `${e.code} ${e.message}`).join(' | '), { results: ev.results });
    x.ruleResults = ev.results; x.conflicts = ev.conflicts; x.deductionsPreview = ev.allocations;
  }
  const before = x.status;
  const hist = [...(x.history || []), { action, from: before, to: t.to, by: actor.uid, byName: fullName(actor.employee), at: nowISO(), comment: comment || '' }];
  const patch = { status: t.to, history: hist, updatedAt: nowISO(), updatedBy: actor.uid, ruleResults: x.ruleResults || [], conflicts: x.conflicts || [], deductionsPreview: x.deductionsPreview || [] };
  await db.collection('leaveRequests').doc(x.id).update(patch);
  const out = { ...x, ...patch };
  const link = `#/request/${x.id}`; const who = fullName(emp); const when = `${x.startDate} – ${x.endDate} (${x.leaveDays} gün)`;
  if (t.to === 'hr_review') await notify(await hrEmployeeIds(), { code: 'N-03', title: `Yeni ərizə yoxlamaya gəldi: ${who}`, body: when, link });
  if (t.to === 'manager_approval') {
    const approvers = [emp.lineManagerId, map[emp.lineManagerId]?.delegateId].filter(Boolean);
    await notify(approvers.length ? approvers : await roleEmployeeIds('hr_admin'), { code: 'N-04', title: `Təsdiqinizi gözləyir: ${who}`, body: when + ((x.conflicts || []).length ? ` · ⚠ toqquşma: ${(x.conflicts || []).map((c) => c.name).join(', ')}` : ''), link });
  }
  if (['approved', 'rejected', 'returned'].includes(t.to)) await notify(x.employeeId, { code: 'N-05', severity: t.to === 'approved' ? 'success' : 'warning', title: `Ərizəniz: ${STATUS_LABELS[t.to]}`, body: when + (comment ? ` — ${comment}` : ''), link });
  if (action === 'submit' && (x.conflicts || []).length) {
    await notify(x.employeeId, { code: 'N-06', severity: 'warning', title: 'Komandada eyni tarixdə başqa məzuniyyət var', body: (x.conflicts || []).map((c) => `${c.name}: ${c.startDate} – ${c.endDate}`).join('; '), link, dedupeKey: `conflict:${x.id}:${x.startDate}` });
  }
  if (t.to === 'approved' && x.supersedesId) {
    const old = await getDoc('leaveRequests', x.supersedesId);
    if (old && !['cancelled', 'superseded', 'completed'].includes(old.status)) {
      if (old.orderId) await cancelOrder(actor, old.orderId, `Tarix dəyişikliyi: yeni ərizə ${x.id}`);
      await db.collection('leaveRequests').doc(old.id).update({ status: 'superseded', updatedAt: nowISO(), history: [...(old.history || []), { action: 'superseded', by: actor.uid, at: nowISO(), comment: x.id }] });
    }
  }
  if (t.to === 'cancelled' && x.orderId) await cancelOrder(actor, x.orderId, comment || 'Ərizə ləğv edildi');
  await audit(actor, `request.${action}`, 'leaveRequests', x.id, { status: before }, { status: t.to, comment });
  return out;
}

r('POST', '/requests/:id/action', async ({ actor, params, body }) => {
  const x = await loadReq(params.id); assertCanSee(actor, x.employeeId);
  if (body.action === 'order') {
    if (!isHr(actor)) throw forbidden();
    if (!['approved', 'confirmed'].includes(x.status)) throw bad('Yalnız təsdiqlənmiş ərizə üçün');
    const o = await createOrderForRequest(x, actor); return { order: o };
  }
  if (body.action === 'reschedule') {
    if (x.employeeId !== actor.employeeId && !isHr(actor)) throw forbidden();
    if (!['approved', 'confirmed', 'ordered'].includes(x.status)) throw bad('Yalnız təsdiqlənmiş ərizə üçün');
    const { db } = admin(); const id = newId('leaveRequests');
    const draft = { ...x, status: 'draft', supersedesId: x.id, orderId: null, orderNumber: null, createdAt: nowISO(), createdBy: actor.uid, history: [{ action: 'create', by: actor.uid, at: nowISO(), comment: `Tarix dəyişikliyi: ${x.id}` }] };
    delete draft.id;
    await db.collection('leaveRequests').doc(id).set(draft);
    if (x.status === 'approved') await db.collection('leaveRequests').doc(x.id).update({ status: 'approved', rescheduleRequested: true });
    return { request: { id, ...draft } };
  }
  const out = await doAction(actor, x, body.action, String(body.comment || '').slice(0, 1000));
  return { request: out };
});

// ---------- komanda təqvimi ----------
r('GET', '/team', async ({ actor, query }) => {
  const { map } = await employees();
  const from = query.from || today().slice(0, 7) + '-01'; const to = query.to || addDays(from, 62);
  let ids;
  if (seesAll(actor)) ids = Object.values(map).filter((e) => e.status !== 'terminated').map((e) => e.id);
  else {
    const me = map[actor.employeeId];
    const peers = Object.values(map).filter((e) => me && me.lineManagerId && e.lineManagerId === me.lineManagerId).map((e) => e.id);
    ids = [...new Set([actor.employeeId, ...peers, ...actor.subs])];
  }
  if (query.orgUnitId) ids = ids.filter((i) => map[i]?.orgUnitId === query.orgUnitId);
  if (query.managerId) ids = ids.filter((i) => map[i]?.lineManagerId === query.managerId || i === query.managerId);
  const idSet = new Set(ids);
  const reqs = (await loadAll('leaveRequests', [['startDate', '<=', to]])).filter((x) => idSet.has(x.employeeId) && x.endDate >= from && ACTIVE_REQ.concat(['draft']).includes(x.status));
  const full = (eid) => eid === actor.employeeId || canSeeEmployee(actor, eid);
  const entries = reqs.filter((x) => x.status !== 'draft' || x.employeeId === actor.employeeId)
    .map((x) => ({ id: full(x.employeeId) ? x.id : null, employeeId: x.employeeId, startDate: x.startDate, endDate: x.endDate, status: x.status, leaveDays: full(x.employeeId) ? x.leaveDays : null }));
  return { from, to, employees: ids.map((i) => ({ ...pub(map[i]) })).sort((a, b) => (a.lastName || '').localeCompare(b.lastName || '')), entries };
});

// ---------- izləmə ----------
r('GET', '/tracking', async ({ actor, query }) => {
  if (!seesAll(actor) && !actor.subs.size) throw forbidden();
  const { map, list } = await employees(); const cfg = await config();
  const year = Number(query.year || today().slice(0, 4));
  const [reqs, orders, adjs] = await Promise.all([loadAll('leaveRequests'), loadAll('orders'), loadAll('adjustments')]);
  const visible = list.filter((e) => e.status !== 'terminated' && (seesAll(actor) || actor.subs.has(e.id)));
  const t = today();
  const rows = visible.map((e) => {
    const rq = reqs.filter((x) => x.employeeId === e.id); const od = orders.filter((x) => x.employeeId === e.id);
    const consumers = toConsumers(rq, od);
    const bal = computeBalance({ emp: e, today: t, consumers, ctx: empCtx(e, cfg, adjs.filter((a) => a.employeeId === e.id)) });
    const y0 = `${year}-01-01`, y1 = `${year}-12-31`;
    let base = 0; for (const wy of bal.workYears) { if (wy.start > y1) continue; base += wy.entitlement - wy.consumers.filter((c) => c.startDate < y0).reduce((s, c) => s + c.days, 0); }
    const planned = consumers.filter((c) => c.startDate >= y0 && c.startDate <= y1).reduce((s, c) => s + c.leaveDays, 0);
    const oldest = bal.workYears.filter((w) => w.status === 'closed' && w.remaining > 0).map((w) => w.start)[0] || null;
    return { employeeId: e.id, name: fullName(e), orgUnitId: e.orgUnitId, lineManagerId: e.lineManagerId, totals: bal.totals, coveragePct: base > 0 ? Math.round(planned / base * 1000) / 10 : 100, planned, base, oldestOpenWorkYear: oldest };
  });
  const visIds = new Set(visible.map((e) => e.id));
  const vreqs = reqs.filter((x) => visIds.has(x.employeeId)).map((x) => ({ ...x, employeeName: fullName(map[x.employeeId]) }));
  const vorders = orders.filter((x) => visIds.has(x.employeeId));
  const limit = cfg.settings.planCoverageLimitPct;
  const kpi = {
    employees: rows.length,
    belowLimit: rows.filter((x) => limit && x.coveragePct < limit).length,
    pendingApprovals: vreqs.filter((x) => ['hr_review', 'manager_approval', 'submitted'].includes(x.status)).length,
    onLeaveToday: vreqs.filter((x) => ['ordered', 'in_progress', 'approved', 'confirmed'].includes(x.status) && x.startDate <= t && x.endDate >= t).length,
    ordersAwaitingSignature: vorders.filter((o) => o.status === 'pending_signature').length,
    awaitingPayment: vorders.filter((o) => o.status === 'signed').length,
    oldBalances: rows.filter((x) => x.oldestOpenWorkYear).length,
    negative: rows.filter((x) => x.totals.yearEnd < 0).length,
  };
  const byMonth = Array.from({ length: 12 }, () => 0);
  for (const x of vreqs) if (ACTIVE_REQ.includes(x.status) && x.startDate.startsWith(String(year))) byMonth[Number(x.startDate.slice(5, 7)) - 1] += x.leaveDays;
  return { year, limit, kpi, rows, requests: vreqs, byMonth };
});

// ---------- əmrlər ----------
async function saveSignature(actor, docType, docId, image, payload) {
  if (typeof image !== 'string' || !image.startsWith('data:image/png;base64,') || image.length > 400000) throw bad('İmza şəkli səhvdir');
  const { db } = admin(); const id = newId('signatures');
  const docHash = crypto.createHash('sha256').update(String(payload)).digest('hex');
  await db.collection('signatures').doc(id).set({ employeeId: actor.employeeId, uid: actor.uid, name: fullName(actor.employee), docType, docId, docHash, image, at: nowISO() });
  return id;
}

async function cancelOrder(actor, orderId, reason) {
  const { db } = admin();
  const o = await getDoc('orders', orderId); if (!o) throw notFound('Əmr tapılmadı');
  if (o.status === 'cancelled') return o;
  const number = await nextOrderNumber('VAC-L');
  const cid = newId('orders');
  await db.collection('orders').doc(cid).set({ number, date: today(), type: 'cancel', cancelsOrderId: orderId, cancelsNumber: o.number, employeeId: o.employeeId, requestId: o.requestId, reason, status: 'pending_signature', signatures: {}, employeeSnapshot: o.employeeSnapshot, source: 'system', createdAt: nowISO(), createdBy: actor?.uid || 'system', startDate: o.startDate, endDate: o.endDate, leaveDays: o.leaveDays });
  await db.collection('orders').doc(orderId).update({ status: 'cancelled', cancelledBy: cid, cancelledAt: nowISO() });
  await notify([o.employeeId, ...(await hrEmployeeIds())], { code: 'N-09', title: `Ləğv əmri: ${number}`, body: `${o.number} ləğv edildi. ${reason}`, link: `#/order/${cid}` });
  await audit(actor, 'order.cancel', 'orders', orderId, { status: o.status }, { status: 'cancelled', cancelOrder: number, reason });
  return o;
}

r('GET', '/orders', async ({ actor, query }) => {
  const { map } = await employees();
  let list = query.scope === 'mine' ? await loadAll('orders', [['employeeId', '==', actor.employeeId]]) : (await loadAll('orders')).filter((o) => canSeeEmployee(actor, o.employeeId) && (seesAll(actor) || o.employeeId === actor.employeeId || actor.subs.has(o.employeeId)));
  if (query.year) list = list.filter((o) => (o.date || '').startsWith(query.year) || (o.startDate || '').startsWith(query.year));
  return list.sort((a, b) => ((a.number || '') < (b.number || '') ? 1 : -1)).map((o) => ({ ...o, employeeName: fullName(map[o.employeeId]) }));
});

r('GET', '/orders/:id', async ({ actor, params }) => {
  const o = await getDoc('orders', params.id); if (!o) throw notFound(); assertCanSee(actor, o.employeeId);
  const sigIds = Object.values(o.signatures || {}).map((s) => s.signatureId).filter(Boolean);
  const sigs = {}; for (const id of sigIds) { const s = await getDoc('signatures', id); if (s) sigs[id] = { image: s.image, name: s.name, at: s.at, docHash: s.docHash }; }
  const cfg = await config();
  const req = o.requestId ? await getDoc('leaveRequests', o.requestId) : null;
  const consent = req?.consentSignatureId ? await getDoc('signatures', req.consentSignatureId) : null;
  return { order: o, signatures: sigs, settings: { companyName: cfg.settings.companyName, orderSignerTitle: cfg.settings.orderSignerTitle, showPayOnOrder: cfg.settings.showPayOnOrder }, request: req, consent: consent ? { image: consent.image, name: consent.name, at: consent.at } : null, canSignHr: isHr(actor), canSignEmployee: actor.employeeId === o.employeeId, canPay: has(actor, 'payroll', 'hr_admin') };
});

r('POST', '/orders/:id/sign', async ({ actor, params, body }) => {
  const { db } = admin();
  const o = await getDoc('orders', params.id); if (!o) throw notFound();
  const role = body.role;
  if (role === 'hr' && !isHr(actor)) throw forbidden();
  if (role === 'employee' && actor.employeeId !== o.employeeId) throw forbidden();
  if (!['hr', 'employee'].includes(role)) throw bad('Rol səhvdir');
  if (o.status !== 'pending_signature') throw bad('Bu əmr imza gözləmir');
  if (o.signatures?.[role]) throw bad('Artıq imzalanıb');
  const payload = JSON.stringify({ number: o.number, employeeId: o.employeeId, startDate: o.startDate, endDate: o.endDate, leaveDays: o.leaveDays, deductions: o.deductions || [] });
  const sid = await saveSignature(actor, 'order', o.id, body.image, payload);
  const signatures = { ...(o.signatures || {}), [role]: { signatureId: sid, by: actor.uid, name: fullName(actor.employee), at: nowISO() } };
  const done = signatures.hr && signatures.employee;
  await db.collection('orders').doc(o.id).update({ signatures, status: done ? (o.type === 'cancel' ? 'executed' : 'signed') : 'pending_signature', signedAt: done ? nowISO() : null });
  if (done && o.type === 'grant') await notify(await roleEmployeeIds('payroll'), { code: 'N-10', title: `Ödəniş gözləyir: ${o.number}`, body: `${o.employeeSnapshot?.fullName} — ${o.payoutOption === 'with_salary' ? 'ay sonu maaşla' : 'məzuniyyətdən əvvəl'}`, link: `#/order/${o.id}`, dedupeKey: `pay:${o.id}` });
  await audit(actor, 'order.sign', 'orders', o.id, null, { role });
  return { ok: true, status: done ? 'signed' : 'pending_signature' };
});

r('POST', '/orders/:id/paid', async ({ actor, params }) => {
  requireRole(actor, 'payroll', 'hr_admin');
  const o = await getDoc('orders', params.id); if (!o) throw notFound();
  if (o.type !== 'grant' || !['signed'].includes(o.status)) throw bad('Yalnız imzalanmış əmr ödənilə bilər');
  await admin().db.collection('orders').doc(o.id).update({ status: 'paid', paidAt: nowISO(), paidBy: actor.uid });
  await notify(o.employeeId, { code: 'N-10', severity: 'success', title: `Məzuniyyət haqqı ödənildi (${o.number})`, link: `#/order/${o.id}` });
  await audit(actor, 'order.paid', 'orders', o.id, null, {});
  return { ok: true };
});

r('POST', '/orders/:id/cancel', async ({ actor, params, body }) => {
  if (!isHr(actor)) throw forbidden();
  const o = await getDoc('orders', params.id); if (!o) throw notFound();
  if (!body.reason) throw bad('Səbəb məcburidir');
  await cancelOrder(actor, o.id, body.reason);
  if (o.requestId) { const x = await getDoc('leaveRequests', o.requestId); if (x && !['cancelled', 'superseded'].includes(x.status)) await admin().db.collection('leaveRequests').doc(x.id).update({ status: 'cancelled', updatedAt: nowISO() }); }
  return { ok: true };
});

/** Köhnə (artıq verilmiş) əmrlərin importu */
r('POST', '/orders/import', async ({ actor, body }) => {
  if (!isHr(actor)) throw forbidden();
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 2000) : [];
  const cfg = await config(); const { list } = await employees(); const { db } = admin();
  const byTabel = Object.fromEntries(list.map((e) => [String(e.tabelNo || '').trim(), e]));
  const existing = await loadAll('orders'); const numbers = new Set(existing.map((o) => o.number));
  const out = []; const plan = [];
  const pendingByEmp = {};
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]; const errors = [];
    const emp = byTabel[String(row.tabelNo || '').trim()];
    if (!emp) errors.push('Tabel № üzrə işçi tapılmadı');
    if (!row.number) errors.push('Əmr № boşdur'); else if (numbers.has(String(row.number))) errors.push('Bu nömrəli əmr artıq var');
    for (const k of ['date', 'startDate']) if (!isValidISO(row[k])) errors.push(`${k} tarixi səhvdir (YYYY-MM-DD)`);
    const leaveDays = Number(row.leaveDays);
    if (!(leaveDays > 0)) errors.push('Gün sayı səhvdir');
    let deductions = null; let endDate = row.endDate;
    if (!errors.length) {
      if (!isValidISO(endDate)) endDate = cfg.cal.endDateFor(row.startDate, leaveDays);
      const wys = workYearsFor(emp.hireDate, row.startDate);
      if (row.wyStart) {
        if (!wys.find((w) => w.start === row.wyStart)) errors.push(`İş ili başlanğıcı ${row.wyStart} bu işçi üçün mövcud deyil (işə qəbul: ${emp.hireDate})`);
        const baseDays = Number(row.baseDays ?? leaveDays); const extraDays = Number(row.extraDays || 0);
        if (baseDays + extraDays !== leaveDays) errors.push('Əsas + əlavə günlər ümumi günə bərabər deyil');
        deductions = [{ wyStart: row.wyStart, wyEnd: wys.find((w) => w.start === row.wyStart)?.end, component: 'base', days: baseDays }];
        if (extraDays) deductions.push({ wyStart: row.wyStart, wyEnd: wys.find((w) => w.start === row.wyStart)?.end, component: row.extraType || 'seniority', days: extraDays });
        deductions = deductions.filter((d) => d.days > 0);
      }
      if (!errors.length) {
        // balans yoxlaması (əvvəlki importlar daxil)
        const [rq, od, adj] = pendingByEmp[emp.id] || (pendingByEmp[emp.id] = await Promise.all([loadAll('leaveRequests', [['employeeId', '==', emp.id]]), loadAll('orders', [['employeeId', '==', emp.id]]), loadAll('adjustments', [['employeeId', '==', emp.id]])]));
        const tmp = { id: `imp${i}`, type: 'grant', status: 'executed', number: row.number, startDate: row.startDate, leaveDays, deductions: deductions || undefined };
        const consumers = toConsumers(rq, [...od, tmp]);
        const bal = computeBalance({ emp, today: today(), consumers, ctx: empCtx(emp, cfg, adj) });
        const res = bal.results[tmp.id];
        if (res.shortfall > 0) errors.push(`Balans kifayət etmir (${res.shortfall} gün)`);
        const neg = bal.workYears.find((w) => Object.values(w.rem).some((v) => v < 0));
        if (neg) errors.push(`${neg.start} iş ilində komponent mənfiyə düşür`);
        if (!errors.length) { deductions = res.allocations; tmp.deductions = deductions; od.push(tmp); }
      }
    }
    out.push({ row: i + 1, tabelNo: row.tabelNo, number: row.number, employee: emp ? fullName(emp) : null, errors, deductions });
    if (!errors.length) { numbers.add(String(row.number)); plan.push({ emp, row, leaveDays, endDate, deductions }); }
  }
  if (!body.dryRun && !out.some((x) => x.errors.length)) {
    const batch = db.batch();
    for (const p of plan) {
      const id = newId('orders');
      batch.set(db.collection('orders').doc(id), {
        number: String(p.row.number), date: p.row.date, type: 'grant', employeeId: p.emp.id, requestId: null, startDate: p.row.startDate, endDate: p.endDate,
        returnDate: cfg.cal.nextWorkingDay(addDays(p.endDate, 1)), leaveDays: p.leaveDays, deductions: p.deductions, payoutOption: 'before_leave',
        status: p.endDate < today() ? 'executed' : 'signed', source: 'import', signatures: {}, employeeSnapshot: { fullName: fullName(p.emp), tabelNo: p.emp.tabelNo || '' },
        note: p.row.note || '', createdAt: nowISO(), createdBy: actor.uid,
      });
    }
    await batch.commit();
    await audit(actor, 'order.import', 'orders', null, null, { count: plan.length });
    return { imported: plan.length, rows: out };
  }
  return { dryRun: true, ok: !out.some((x) => x.errors.length), rows: out };
});

// ---------- bildirişlər ----------
r('GET', '/notifications', async ({ actor }) => (await loadAll('notifications', [['employeeId', '==', actor.employeeId]])).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 200));
r('POST', '/notifications/read', async ({ actor, body }) => {
  const { db } = admin();
  const list = await loadAll('notifications', [['employeeId', '==', actor.employeeId]]);
  const batch = db.batch(); let n = 0;
  for (const x of list) if (!x.readAt && (body.all || (body.ids || []).includes(x.id))) { batch.update(db.collection('notifications').doc(x.id), { readAt: nowISO() }); n++; }
  if (n) await batch.commit();
  return { updated: n };
});

// ---------- kalkulyatorlar ----------
r('POST', '/calc/tax', async ({ body }) => {
  const cfg = await config(); const rules = taxRulesFor(cfg, Number(body.year || today().slice(0, 4)));
  if (body.net != null && body.net !== '') return netToGross(Number(body.net), rules);
  return grossToNet(Number(body.gross), rules);
});
r('POST', '/calc/pay', async ({ actor, body }) => {
  const empId = body.employeeId || actor.employeeId;
  if (empId !== actor.employeeId && !has(actor, 'hr', 'hr_admin', 'payroll')) throw forbidden();
  const cfg = await config(); const { map } = await employees(); const emp = map[empId]; if (!emp) throw notFound();
  if (!isValidISO(body.startDate)) throw bad('Tarix səhvdir');
  const hist = await loadAll('payrollHistory', [['employeeId', '==', empId]]);
  const leaveDays = Number(body.leaveDays) || 0;
  const endDate = leaveDays ? cfg.cal.endDateFor(body.startDate, leaveDays) : null;
  const est = estimateVacationPay({ history: hist, leaveStart: body.startDate, leaveDays, monthlyGross: body.monthlyGross || emp.monthlyGross, avgDaysInMonth: cfg.settings.avgDaysInMonth, taxRules: taxRulesFor(cfg, Number(body.startDate.slice(0, 4))), payoutOption: body.payoutOption });
  return { ...est, endDate, history: hist.sort((a, b) => (a.month < b.month ? 1 : -1)).slice(0, 12) };
});

// ---------- admin ----------
r('GET', '/admin/employees', async ({ actor }) => {
  if (!seesAll(actor)) throw forbidden();
  const { list } = await employees(true); const users = await loadAll('users');
  const byEmp = Object.fromEntries(users.map((u) => [u.employeeId, u]));
  return list.map((e) => ({ ...e, roles: byEmp[e.id]?.roles || [], uid: byEmp[e.id]?.id || null, hasLogin: !!byEmp[e.id] }));
});

r('POST', '/admin/employees', async ({ actor, body }) => {
  if (!isHr(actor)) throw forbidden();
  const { db, auth } = admin();
  const e = body.employee || {};
  for (const k of ['firstName', 'lastName', 'hireDate']) if (!e[k]) throw bad(`${k} məcburidir`);
  if (!isValidISO(e.hireDate)) throw bad('İşə qəbul tarixi səhvdir');
  const id = e.id || newId('employees');
  const before = e.id ? await getDoc('employees', id) : null;
  const doc = {
    firstName: e.firstName, lastName: e.lastName, patronymic: e.patronymic || '', email: (e.email || '').toLowerCase(), tabelNo: e.tabelNo || '',
    positionId: e.positionId || null, orgUnitId: e.orgUnitId || null, lineManagerId: e.lineManagerId || null, hireDate: e.hireDate,
    priorExperienceDays: Number(e.priorExperienceDays || 0), monthlyGross: Number(e.monthlyGross || 0), status: e.status || 'active',
    extraLeaveGrants: Array.isArray(e.extraLeaveGrants) ? e.extraLeaveGrants.map((g) => ({ type: g.type || 'other', days: Number(g.days) || 0, from: g.from || '', to: g.to || '', note: g.note || '' })) : [],
    delegateId: e.delegateId || null, delegateFrom: e.delegateFrom || null, delegateTo: e.delegateTo || null,
    updatedAt: nowISO(), updatedBy: actor.uid, ...(before ? {} : { createdAt: nowISO(), createdBy: actor.uid }),
  };
  if (doc.lineManagerId === id) throw bad('İşçi öz rəhbəri ola bilməz');
  await db.collection('employees').doc(id).set(doc, { merge: true });
  let login = null;
  if (body.password || body.roles) {
    const roles = (body.roles || ['employee']).filter((x) => ['employee', 'hr', 'hr_admin', 'payroll', 'viewer', 'sys_admin'].includes(x));
    if (roles.some((x) => ['hr_admin', 'sys_admin'].includes(x)) && !has(actor, 'hr_admin', 'sys_admin')) throw forbidden('Bu rolu yalnız HR Admin verə bilər');
    const users = await loadAll('users', [['employeeId', '==', id]]);
    let uid = users[0]?.id;
    if (!uid) {
      if (!doc.email) throw bad('Giriş üçün e-poçt məcburidir');
      if (!body.password || String(body.password).length < 8) throw bad('Parol ən azı 8 simvol olmalıdır');
      try { uid = (await auth.getUserByEmail(doc.email)).uid; await auth.updateUser(uid, { password: String(body.password), displayName: `${doc.firstName} ${doc.lastName}` }); }
      catch (err) { uid = (await auth.createUser({ email: doc.email, password: String(body.password), displayName: `${doc.firstName} ${doc.lastName}` })).uid; }
    } else if (body.password) await auth.updateUser(uid, { password: String(body.password) });
    await db.collection('users').doc(uid).set({ email: doc.email, employeeId: id, roles, updatedAt: nowISO() }, { merge: true });
    login = { uid, roles };
  }
  invalidateEmployees();
  await audit(actor, before ? 'employee.update' : 'employee.create', 'employees', id, before, doc);
  return { id, login };
});

r('POST', '/admin/adjustments', async ({ actor, body }) => {
  if (!isHr(actor)) throw forbidden();
  const { map } = await employees(); const emp = map[body.employeeId]; if (!emp) throw notFound();
  if (!body.reason) throw bad('Səbəb məcburidir (BR-14)');
  const days = Number(body.days); if (!days) throw bad('Gün sayı səhvdir');
  const wys = workYearsFor(emp.hireDate, addDays(today(), 400));
  if (!wys.find((w) => w.start === body.workYearStart)) throw bad('İş ili səhvdir');
  const id = newId('adjustments');
  const doc = { employeeId: emp.id, workYearStart: body.workYearStart, days, reason: body.reason, docRef: body.docRef || '', by: actor.uid, byName: fullName(actor.employee), at: nowISO() };
  await admin().db.collection('adjustments').doc(id).set(doc);
  // balans mənfi olmamalıdır
  const { bal } = await balanceFor(emp.id);
  if (bal.workYears.some((w) => w.remaining < 0)) { await admin().db.collection('adjustments').doc(id).delete(); throw bad('Bu düzəliş balansı mənfiyə salır (BR-03)'); }
  await notify(emp.id, { code: 'N-13', title: `Balansınızda düzəliş: ${days > 0 ? '+' : ''}${days} gün`, body: body.reason, link: '#/explain' });
  await audit(actor, 'balance.adjust', 'adjustments', id, null, doc);
  return { id };
});

r('PUT', '/admin/settings', async ({ actor, body }) => {
  requireRole(actor, 'hr_admin');
  const before = await getDoc('settings', 'vacation');
  const allowed = ['planCoverageLimitPct', 'coverageReminderEveryDays', 'reminderDaysBefore', 'escalationDaysBefore', 'orderLeadDays', 'minLeadDays', 'firstLeaveAfterMonths', 'minPartDays', 'maxConcurrentPct', 'maxConcurrentCount', 'approvalChain', 'deductionOrder', 'excludeFromLeaveTypes', 'seniorityRules', 'avgDaysInMonth', 'carryOverAlertYears', 'requireConfirmationForOrder', 'showPayOnOrder', 'companyName', 'orderSignerTitle'];
  const patch = {}; for (const k of allowed) if (k in body) patch[k] = body[k];
  if (patch.approvalChain && patch.approvalChain[patch.approvalChain.length - 1] !== 'line_manager') throw bad('Line Manager həmişə sonuncu təsdiqləyəndir');
  await admin().db.collection('settings').doc('vacation').set(patch, { merge: true });
  invalidateConfig(); await audit(actor, 'settings.update', 'settings', 'vacation', before, patch);
  return { ok: true };
});

r('PUT', '/admin/calendar/:year', async ({ actor, params, body }) => {
  requireRole(actor, 'hr_admin');
  const days = body.days || {};
  for (const [d, v] of Object.entries(days)) if (!isValidISO(d) || !d.startsWith(params.year) || !['holiday', 'mourning', 'nonworking_transfer', 'working_transfer', 'preholiday_short'].includes(v.type)) throw bad(`Səhv gün: ${d}`);
  const doc = { year: Number(params.year), days, decreeRef: body.decreeRef || '', verified: !!body.verified, updatedAt: nowISO(), updatedBy: actor.uid };
  await admin().db.collection('calendar').doc(String(params.year)).set(doc);
  invalidateConfig(); await audit(actor, 'calendar.update', 'calendar', params.year, null, { count: Object.keys(days).length });
  return { ok: true };
});

r('PUT', '/admin/taxrules/:year', async ({ actor, params, body }) => {
  requireRole(actor, 'hr_admin');
  if (!Array.isArray(body.incomeTax) || !body.employee) throw bad('Format səhvdir');
  await admin().db.collection('taxRules').doc(String(params.year)).set({ ...body, year: Number(params.year), updatedAt: nowISO() });
  invalidateConfig(); await audit(actor, 'tax.update', 'taxRules', params.year, null, {});
  return { ok: true };
});

r('POST', '/admin/orgunits', async ({ actor, body }) => {
  requireRole(actor, 'hr_admin');
  const id = body.id || newId('orgUnits');
  if (!body.nameAz) throw bad('Ad məcburidir');
  await admin().db.collection('orgUnits').doc(id).set({ nameAz: body.nameAz, nameEn: body.nameEn || body.nameAz, parentId: body.parentId || null, headEmployeeId: body.headEmployeeId || null }, { merge: true });
  invalidateConfig(); return { id };
});
r('POST', '/admin/positions', async ({ actor, body }) => {
  requireRole(actor, 'hr_admin');
  const id = body.id || newId('positions');
  if (!body.titleAz) throw bad('Ad məcburidir');
  await admin().db.collection('positions').doc(id).set({ titleAz: body.titleAz, titleEn: body.titleEn || body.titleAz, baseLeaveDays: Number(body.baseLeaveDays || 21), extraLeaveDays: Number(body.extraLeaveDays || 0), legalRef: body.legalRef || '' }, { merge: true });
  invalidateConfig(); return { id };
});
r('POST', '/admin/campaigns', async ({ actor, body }) => {
  requireRole(actor, 'hr_admin');
  if (!body.year || !isValidISO(body.opensAt) || !isValidISO(body.closesAt)) throw bad('İl və tarixlər məcburidir');
  const cfg = await config();
  if (!cfg.calendars[String(body.year)]) throw bad(`${body.year} ili üçün istehsalat təqvimi yoxdur — əvvəlcə təqvimi daxil edin`);
  await admin().db.collection('campaigns').doc(String(body.year)).set({ year: Number(body.year), opensAt: body.opensAt, closesAt: body.closesAt, coverageLimitPct: Number(body.coverageLimitPct ?? cfg.settings.planCoverageLimitPct), status: 'open', createdAt: nowISO() });
  invalidateConfig();
  const { list } = await employees();
  await notify(list.filter((e) => e.status !== 'terminated').map((e) => e.id), { code: 'N-01', title: `${body.year} ili üçün məzuniyyət planlaşdırması başladı`, body: `Son tarix: ${body.closesAt}. Balansınızın ən azı ${body.coverageLimitPct ?? cfg.settings.planCoverageLimitPct}%-ni planlaşdırın.`, link: '#/scheduler', dedupeKey: `campaign:${body.year}` });
  return { ok: true };
});
r('POST', '/admin/payroll', async ({ actor, body }) => {
  requireRole(actor, 'hr_admin', 'payroll');
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 5000) : [];
  const { list } = await employees(); const byTabel = Object.fromEntries(list.map((e) => [String(e.tabelNo), e]));
  const { db } = admin(); const batch = db.batch(); let n = 0; const errors = [];
  for (const [i, x] of rows.entries()) {
    const emp = byTabel[String(x.tabelNo)];
    if (!emp || !/^\d{4}-\d{2}$/.test(x.month) || !(Number(x.gross) >= 0)) { errors.push({ row: i + 1, error: 'Səhv sətir' }); continue; }
    batch.set(db.collection('payrollHistory').doc(`${emp.id}_${x.month}`), { employeeId: emp.id, month: x.month, gross: Number(x.gross), includedInAverage: x.includedInAverage !== false });
    n++;
  }
  if (!errors.length && n) await batch.commit();
  return { imported: errors.length ? 0 : n, errors };
});
r('POST', '/admin/run-daily', async ({ actor, body }) => { requireRole(actor, 'hr_admin'); return runDaily(body.date || today()); });
r('GET', '/admin/audit', async ({ actor }) => { requireRole(actor, 'hr_admin', 'viewer'); return (await loadAll('auditLog')).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 500); });
r('GET', '/admin/taxrules', async () => { const cfg = await config(); return cfg.taxRules; });

// ---------- cron ----------
r('GET', '/cron/daily', async ({ req }) => {
  const secret = process.env.CRON_SECRET;
  const h = req.headers.authorization || '';
  if (!secret || h !== `Bearer ${secret}`) throw forbidden('Cron secret səhvdir');
  return runDaily(today());
}, { public: true });

// ---------- chatbot ----------
r('POST', '/chat/auth', async ({ req, body }) => chatAuth(req, body), { public: true });
r('POST', '/chat', async ({ actor, body }) => chat(actor, body));
