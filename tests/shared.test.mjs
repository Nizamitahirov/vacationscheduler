import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCalendar, SEED_CALENDARS } from '../shared/calendar.js';
import { computeBalance, seniorityDays, workYearsFor, planCoverage } from '../shared/balance.js';
import { evaluateRequest, DEFAULT_SETTINGS } from '../shared/rules.js';
import { grossToNet, netToGross, SEED_TAX_RULES } from '../shared/tax.js';
import { estimateVacationPay } from '../shared/pay.js';
import { transition } from '../shared/workflow.js';

const cal = makeCalendar(SEED_CALENDARS);
const emp = { id: 'e1', hireDate: '2023-03-15', priorExperienceDays: 0 };
const ctx = (extra = {}) => ({ cal, settings: DEFAULT_SETTINGS, emp, empCtx: { baseDays: 21 }, today: '2026-01-05', myRequests: [], myOrders: [], team: [], teamSize: 5, ...extra });

test('calendar: working days and holidays', () => {
  assert.equal(cal.isWorkingDay('2026-03-16'), true);
  assert.equal(cal.isWorkingDay('2026-03-20'), false);
  assert.equal(cal.isWorkingDay('2026-03-09'), false);
  assert.equal(cal.isWorkingDay('2026-03-14'), false); // şənbə
  assert.equal(cal.countLeaveDays('2026-03-16', '2026-03-29'), 6); // 20-27 istisna (8)
});

test('calendar: endDateFor skips holidays, counts weekends', () => {
  // 16 mart (B.e) + 14 gün: 16-19 (4), 20-27 istisna, 28,29 (6), 30 istisna, 31.. 
  const end = cal.endDateFor('2026-03-16', 14);
  assert.equal(cal.countLeaveDays('2026-03-16', end), 14);
  assert.ok(end > '2026-03-29');
  assert.equal(cal.endDateFor('2026-07-06', 14), '2026-07-19');
});

test('seniority', () => {
  assert.equal(seniorityDays(4), 0); assert.equal(seniorityDays(5), 2); assert.equal(seniorityDays(12), 4); assert.equal(seniorityDays(16), 6);
});

test('work years', () => {
  const w = workYearsFor('2023-03-15', '2026-01-05');
  assert.equal(w.length, 3); assert.equal(w[2].start, '2025-03-15'); assert.equal(w[2].end, '2026-03-14');
});

test('FIFO deductions across work years, base first', () => {
  const orders = [{ id: 'o1', type: 'grant', status: 'executed', number: 'VAC-1', startDate: '2024-07-01', leaveDays: 18, deductions: [{ wyStart: '2023-03-15', component: 'base', days: 18 }] }];
  const consumers = [{ id: 'o1', kind: 'order', ref: 'VAC-1', startDate: '2024-07-01', leaveDays: 18, fixedDeductions: orders[0].deductions },
    { id: 'r1', kind: 'request', startDate: '2026-02-02', leaveDays: 10, status: 'approved' }];
  const b = computeBalance({ emp: { ...emp, extraLeaveGrants: [{ type: 'social', days: 2, from: '2020-01-01' }] }, today: '2026-01-05', consumers, ctx: { baseDays: 21 } });
  const a = b.results.r1.allocations;
  assert.deepEqual(a.map((x) => [x.wyStart, x.component, x.days]), [['2023-03-15', 'base', 3], ['2023-03-15', 'social', 2], ['2024-03-15', 'base', 5]]);
  assert.equal(b.totals.current, 69 - 18);
  assert.equal(b.totals.yearEnd, 69 - 28);
});

test('BR-01: 7+7+7 blocked, 14 allowed', () => {
  const reqs = [
    { id: 'a', status: 'approved', startDate: '2026-04-06', endDate: '2026-04-12', leaveDays: 7, createdAt: '1' },
    { id: 'b', status: 'approved', startDate: '2026-06-01', endDate: '2026-06-07', leaveDays: 7, createdAt: '2' },
  ];
  // yalnız 2025-03-15 iş ili (21 gün) olan yeni işçi
  const e2 = { id: 'e2', hireDate: '2025-03-16' };
  const r = evaluateRequest(ctx({ emp: e2, myRequests: reqs, today: '2026-01-05', request: { startDate: '2026-02-02', leaveDays: 7 } }));
  assert.ok(r.results.find((x) => x.code === 'BR-01' && x.level === 'error'), JSON.stringify(r.results));
  const r2 = evaluateRequest(ctx({ emp: e2, myRequests: [], request: { startDate: '2026-02-02', leaveDays: 14 } }));
  assert.ok(!r2.results.find((x) => x.code === 'BR-01'));
});

test('BR-02: start on weekend/holiday', () => {
  for (const d of ['2026-02-07', '2026-03-20', '2026-03-09']) {
    const r = evaluateRequest(ctx({ request: { startDate: d, leaveDays: 14 } }));
    assert.ok(r.results.find((x) => x.code === 'BR-02'), d);
  }
});

test('BR-03: no negative balance', () => {
  const r = evaluateRequest(ctx({ emp: { id: 'e3', hireDate: '2025-03-16' }, request: { startDate: '2026-02-02', leaveDays: 22 } }));
  assert.ok(r.results.find((x) => x.code === 'BR-03'));
});

test('BR-08: conflicts', () => {
  const r = evaluateRequest(ctx({ team: [{ employeeId: 'x', name: 'Aysel', startDate: '2026-02-05', endDate: '2026-02-20' }], teamSize: 3, request: { startDate: '2026-02-02', leaveDays: 14 } }));
  const c = r.results.find((x) => x.code === 'BR-08');
  assert.equal(c.level, 'warning'); assert.equal(r.conflicts.length, 1);
});

test('BR-10/BR-11', () => {
  const r = evaluateRequest(ctx({ emp: { id: 'n', hireDate: '2025-11-01' }, request: { startDate: '2026-01-06', leaveDays: 14 } }));
  assert.ok(r.results.find((x) => x.code === 'BR-10'));
  assert.ok(r.results.find((x) => x.code === 'BR-11'));
});

test('tax 2026', () => {
  const t = SEED_TAX_RULES[2026];
  assert.equal(grossToNet(1500, t).items[0].amount, 45);
  assert.equal(grossToNet(3000, t).items[0].amount, 125);
  assert.equal(grossToNet(10000, t).items[0].amount, 905);
  assert.equal(grossToNet(1500, t).net, 1281.5);
  assert.equal(netToGross(1281.5, t).gross, 1500);
});

test('vacation pay', () => {
  const history = Array.from({ length: 12 }, (_, i) => ({ month: `2025-${String(i + 1).padStart(2, '0')}`, gross: 1500 }));
  const p = estimateVacationPay({ history, leaveStart: '2026-02-02', leaveDays: 21, monthlyGross: 1500 });
  assert.equal(p.avgDaily, 49.34); assert.equal(p.gross, 1036.18);
});

test('workflow: LM last, no self approval', () => {
  const req = { employeeId: 'e1', status: 'draft' };
  assert.equal(transition(req, 'submit', { roles: ['employee'], employeeId: 'e1' }).to, 'hr_review');
  assert.equal(transition({ ...req, status: 'hr_review' }, 'approve', { roles: ['hr'], employeeId: 'h' }).to, 'manager_approval');
  assert.ok(transition({ ...req, status: 'manager_approval' }, 'approve', { roles: ['hr'], employeeId: 'h' }).error);
  assert.equal(transition({ ...req, status: 'manager_approval' }, 'approve', { roles: ['line_manager'], employeeId: 'm' }, { isApprover: true }).to, 'approved');
  assert.ok(transition({ ...req, status: 'manager_approval' }, 'approve', { roles: ['line_manager'], employeeId: 'e1' }, { isApprover: true }).error);
});
