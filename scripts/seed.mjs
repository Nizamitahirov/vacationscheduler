// scripts/seed.mjs — nümunə data (Firestore + Firebase Auth demo hesabları)
// İstifadə: GOOGLE_APPLICATION_CREDENTIALS=/path/sa.json node scripts/seed.mjs [--reset] [--password=Demo2026!]
import { admin } from '../server/lib.js';
import { SEED_CALENDARS, makeCalendar } from '../shared/calendar.js';
import { SEED_TAX_RULES } from '../shared/tax.js';
import { DEFAULT_SETTINGS } from '../shared/rules.js';
import { computeBalance, toConsumers } from '../shared/balance.js';
import { addDays, addMonths } from '../shared/dates.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const PASSWORD = args.password || 'Demo2026!';
const DOMAIN = args.domain || 'vacation.demo';
const { db, auth } = admin();
const now = new Date().toISOString();
const COLS = ['settings', 'calendar', 'taxRules', 'positions', 'orgUnits', 'employees', 'users', 'leaveRequests', 'orders', 'adjustments', 'payrollHistory', 'notifications', 'signatures', 'counters', 'auditLog', 'campaigns', 'cronRuns'];

async function wipe() {
  for (const c of COLS) {
    const s = await db.collection(c).get();
    for (let i = 0; i < s.docs.length; i += 400) { const b = db.batch(); s.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref)); await b.commit(); }
  }
}
if (args.reset) { console.log('Silinir...'); await wipe(); }

const positions = {
  p_dir: { titleAz: 'Baş direktor', titleEn: 'CEO', baseLeaveDays: 21, extraLeaveDays: 0 },
  p_head: { titleAz: 'Departament rəhbəri', titleEn: 'Head of department', baseLeaveDays: 21, extraLeaveDays: 0 },
  p_lead: { titleAz: 'Komanda rəhbəri', titleEn: 'Team lead', baseLeaveDays: 21, extraLeaveDays: 0 },
  p_spec: { titleAz: 'Mütəxəssis', titleEn: 'Specialist', baseLeaveDays: 21, extraLeaveDays: 0 },
  p_hr: { titleAz: 'HR mütəxəssisi', titleEn: 'HR specialist', baseLeaveDays: 21, extraLeaveDays: 0 },
  p_acc: { titleAz: 'Mühasib', titleEn: 'Accountant', baseLeaveDays: 21, extraLeaveDays: 0 },
  p_dev: { titleAz: 'Proqramçı', titleEn: 'Software engineer', baseLeaveDays: 21, extraLeaveDays: 0 },
};
const orgUnits = {
  o_root: { nameAz: 'Şirkət MMC', nameEn: 'Company LLC', parentId: null },
  o_hr: { nameAz: 'İnsan resursları', nameEn: 'Human Resources', parentId: 'o_root' },
  o_fin: { nameAz: 'Maliyyə departamenti', nameEn: 'Finance', parentId: 'o_root' },
  o_it: { nameAz: 'İT departamenti', nameEn: 'IT', parentId: 'o_root' },
  o_dev: { nameAz: 'Proqram təminatı komandası', nameEn: 'Software team', parentId: 'o_it' },
  o_ops: { nameAz: 'İnfrastruktur komandası', nameEn: 'Infrastructure team', parentId: 'o_it' },
};
// [id, ad, soyad, ata adı, vəzifə, org, LM, işə qəbul, əvvəlki staj (il), maaş, rollar, login]
const E = [
  ['e01', 'Rəşad', 'Məmmədov', 'Əli oğlu', 'p_dir', 'o_root', null, '2012-02-01', 6, 6500, ['viewer'], 'director'],
  ['e02', 'Leyla', 'Hüseynova', 'Kamal qızı', 'p_head', 'o_hr', 'e01', '2016-05-10', 3, 3800, ['hr_admin'], 'hradmin'],
  ['e03', 'Nigar', 'Əliyeva', 'Rauf qızı', 'p_hr', 'o_hr', 'e02', '2021-09-01', 2, 1900, ['hr'], 'hr'],
  ['e04', 'Səbinə', 'Quliyeva', 'Vaqif qızı', 'p_acc', 'o_fin', 'e05', '2019-03-18', 4, 2100, ['payroll'], 'payroll'],
  ['e05', 'Elçin', 'Rzayev', 'Tofiq oğlu', 'p_head', 'o_fin', 'e01', '2014-11-03', 8, 4200, [], 'finhead'],
  ['e06', 'Tural', 'Həsənov', 'İlqar oğlu', 'p_head', 'o_it', 'e01', '2015-06-15', 5, 4800, [], 'ithead'],
  ['e07', 'Kamran', 'Nəsirov', 'Fuad oğlu', 'p_lead', 'o_dev', 'e06', '2018-04-02', 3, 3500, [], 'devlead'],
  ['e08', 'Aysel', 'Babayeva', 'Elman qızı', 'p_dev', 'o_dev', 'e07', '2020-07-20', 1, 2600, [], 'aysel'],
  ['e09', 'Orxan', 'Kərimov', 'Nazim oğlu', 'p_dev', 'o_dev', 'e07', '2022-01-10', 0, 2300, [], 'orxan'],
  ['e10', 'Günel', 'İsmayılova', 'Rasim qızı', 'p_dev', 'o_dev', 'e07', '2023-03-15', 4, 2400, [], 'gunel'],
  ['e11', 'Fərid', 'Abbasov', 'Səməd oğlu', 'p_dev', 'o_dev', 'e07', '2024-10-01', 2, 2000, [], 'farid'],
  ['e12', 'Murad', 'Cəfərov', 'Elşən oğlu', 'p_dev', 'o_dev', 'e07', '2026-09-01', 0, 1700, [], 'murad'],
  ['e13', 'Rauf', 'Əhmədov', 'Vüqar oğlu', 'p_lead', 'o_ops', 'e06', '2017-08-14', 2, 3300, [], 'opslead'],
  ['e14', 'Zaur', 'Səfərov', 'Hikmət oğlu', 'p_spec', 'o_ops', 'e13', '2010-01-11', 7, 2700, [], 'zaur'],
  ['e15', 'Lalə', 'Novruzova', 'Aydın qızı', 'p_spec', 'o_ops', 'e13', '2021-02-01', 0, 1800, [], 'lale'],
  ['e16', 'Emin', 'Qasımov', 'Mübariz oğlu', 'p_spec', 'o_ops', 'e13', '2025-05-05', 1, 1600, [], 'emin'],
  ['e17', 'Ülviyyə', 'Məmmədli', 'Şahin qızı', 'p_acc', 'o_fin', 'e05', '2019-12-02', 6, 2000, [], 'ulviyye'],
  ['e18', 'Səməd', 'Bağırov', 'Rafiq oğlu', 'p_acc', 'o_fin', 'e05', '2023-06-19', 0, 1500, [], 'samad'],
  ['e19', 'Aynur', 'Vəliyeva', 'Zaur qızı', 'p_hr', 'o_hr', 'e02', '2024-02-12', 1, 1400, [], 'aynur'],
  ['e20', 'Nərmin', 'Əsgərova', 'Oktay qızı', 'p_acc', 'o_fin', 'e05', '2022-09-05', 3, 1750, [], 'narmin'],
];
const grants = {
  e10: [{ type: 'social', days: 2, from: '2023-01-01', to: '', note: '14 yaşınadək 2 uşağı olan qadın' }],
  e15: [{ type: 'social', days: 5, from: '2021-01-01', to: '', note: '3 uşaqlı qadın' }],
  e14: [{ type: 'collective', days: 2, from: '2020-01-01', to: '', note: 'Kollektiv müqavilə — gecə növbəsi' }],
};

const b = db.batch();
b.set(db.collection('settings').doc('vacation'), { ...DEFAULT_SETTINGS, companyName: '“Nümunə Şirkət” MMC' });
for (const [y, c] of Object.entries(SEED_CALENDARS)) b.set(db.collection('calendar').doc(y), c);
for (const [y, t] of Object.entries(SEED_TAX_RULES)) b.set(db.collection('taxRules').doc(y), t);
for (const [id, p] of Object.entries(positions)) b.set(db.collection('positions').doc(id), p);
for (const [id, o] of Object.entries(orgUnits)) b.set(db.collection('orgUnits').doc(id), o);
b.set(db.collection('campaigns').doc('2027'), { year: 2027, opensAt: '2026-12-01', closesAt: '2026-12-25', coverageLimitPct: 75, status: 'open', createdAt: now });
const employees = {};
E.forEach(([id, firstName, lastName, patronymic, positionId, orgUnitId, lineManagerId, hireDate, prior, monthlyGross], i) => {
  const e = { firstName, lastName, patronymic, positionId, orgUnitId, lineManagerId, hireDate, priorExperienceDays: Math.round(prior * 365.25), monthlyGross, email: `${E[i][11]}@${DOMAIN}`, tabelNo: String(1000 + i + 1), status: 'active', extraLeaveGrants: grants[id] || [], createdAt: now };
  employees[id] = { id, ...e };
  b.set(db.collection('employees').doc(id), e);
});
// əmək haqqı tarixçəsi: son 12 ay
for (const e of Object.values(employees)) {
  for (let m = 1; m <= 12; m++) {
    const month = addMonths('2026-12-01', -m).slice(0, 7);
    if (month < e.hireDate.slice(0, 7)) continue;
    const bonus = month.endsWith('-06') ? Math.round(e.monthlyGross * 0.5) : 0;
    b.set(db.collection('payrollHistory').doc(`${e.id}_${month}`), { employeeId: e.id, month, gross: e.monthlyGross + bonus, includedInAverage: true });
  }
}
await b.commit();
console.log('Konfiqurasiya, işçilər, maaş tarixçəsi yazıldı');

// ---------- keçmiş (import edilmiş) əmrlər + ərizələr ----------
const cal = makeCalendar(SEED_CALENDARS);
const ctxFor = (e) => ({ baseDays: positions[e.positionId].baseLeaveDays, positionExtraDays: 0, seniorityRules: DEFAULT_SETTINGS.seniorityRules, deductionOrder: DEFAULT_SETTINGS.deductionOrder });
const orders = {}; const requests = {}; let seq = 0;
function mkOrder(empId, startDate, leaveDays, extra = {}) {
  const e = employees[empId]; const id = `ord_${empId}_${startDate}`;
  const endDate = cal.endDateFor(startDate, leaveDays);
  const o = { id, number: extra.number || `ARX-${startDate.slice(0, 4)}-${String(++seq).padStart(4, '0')}`, date: addDays(startDate, -7), type: 'grant', employeeId: empId, requestId: extra.requestId || null, startDate, endDate, returnDate: cal.nextWorkingDay(addDays(endDate, 1)), leaveDays, calendarDays: leaveDays + cal.excludedBetween(startDate, endDate).length, payoutOption: 'before_leave', status: endDate < '2026-12-09' ? 'executed' : 'signed', source: extra.source || 'import', signatures: {}, employeeSnapshot: { fullName: `${e.lastName} ${e.firstName}`, patronymic: e.patronymic, tabelNo: e.tabelNo, position: positions[e.positionId].titleAz, orgUnit: orgUnits[e.orgUnitId].nameAz }, createdAt: now, createdBy: 'seed' };
  // deduction-ları FIFO ilə hesabla
  const prev = Object.values(orders).filter((x) => x.employeeId === empId);
  const consumers = toConsumers([], [...prev, { ...o, deductions: undefined }]);
  const bal = computeBalance({ emp: e, today: '2026-12-09', consumers, ctx: ctxFor(e) });
  const res = bal.results[id];
  if (res.shortfall > 0) { console.warn('Balans çatmır, keçilir:', empId, startDate); return null; }
  o.deductions = res.allocations;
  orders[id] = o; return o;
}
function mkReq(empId, startDate, leaveDays, status, extra = {}) {
  const e = employees[empId]; const id = `req_${empId}_${startDate}`;
  const endDate = cal.endDateFor(startDate, leaveDays);
  const r = { employeeId: empId, lineManagerId: e.lineManagerId, orgUnitId: e.orgUnitId, type: 'annual', startDate, leaveDays, endDate, returnDate: cal.nextWorkingDay(addDays(endDate, 1)), calendarDays: leaveDays + cal.excludedBetween(startDate, endDate).length, payoutOption: extra.payoutOption || 'before_leave', comment: extra.comment || '', urgent: false, override: false, supersedesId: null, planYear: Number(startDate.slice(0, 4)), ruleResults: [], conflicts: [], deductionsPreview: [], status, createdAt: extra.createdAt || '2026-12-02T09:00:00Z', createdBy: 'seed', history: [{ action: 'create', by: 'seed', byName: `${e.lastName} ${e.firstName}`, at: '2026-12-02T09:00:00Z' }] };
  if (['hr_review', 'manager_approval', 'approved', 'confirmed', 'ordered', 'in_progress'].includes(status)) r.history.push({ action: 'submit', to: 'hr_review', by: 'seed', byName: `${e.lastName} ${e.firstName}`, at: '2026-12-02T09:05:00Z' });
  if (['manager_approval', 'approved', 'confirmed', 'ordered', 'in_progress'].includes(status)) r.history.push({ action: 'approve', to: 'manager_approval', by: 'seed', byName: 'Əliyeva Nigar', at: '2026-12-03T10:00:00Z' });
  if (['approved', 'confirmed', 'ordered', 'in_progress'].includes(status)) r.history.push({ action: 'approve', to: 'approved', by: 'seed', byName: 'Line Manager', at: '2026-12-04T11:00:00Z' });
  requests[id] = { id, ...r }; return requests[id];
}
// keçmiş illər: hər işçiyə işlədiyi illər üzrə məzuniyyətlər (son iş ilində qalıq qalsın)
for (const e of Object.values(employees)) {
  const hireY = Number(e.hireDate.slice(0, 4));
  for (let y = hireY + 1; y <= 2026; y++) {
    if (e.id === 'e14' && y < 2025) continue; // köhnə qalıq ssenarisi (N-12)
    const s1 = cal.nextWorkingDay(`${y}-07-0${(Number(e.id.slice(1)) % 5) + 1}`);
    const o1 = mkOrder(e.id, s1, 14);
    if (o1 && y < 2026) { const s2 = cal.nextWorkingDay(`${y}-10-1${Number(e.id.slice(1)) % 7}`); mkOrder(e.id, s2, 7 + (Number(e.id.slice(1)) % 3)); }
  }
}
// cari ssenarilər (bu gün = 2026-12-09)
const r1 = mkReq('e17', '2026-12-01', 14, 'ordered'); const o1 = mkOrder('e17', '2026-12-01', 14, { requestId: r1.id, source: 'system', number: 'VAC-2026-0001' }); if (o1) { r1.orderId = o1.id; r1.orderNumber = o1.number; o1.status = 'paid'; }
mkReq('e09', '2026-12-14', 5, 'approved', { comment: 'İl sonu' });          // T−5 → bu gün avtomatik əmr
mkReq('e20', '2026-12-21', 7, 'approved');                                   // T−14/T−7 xatırlatma
mkReq('e18', '2026-12-28', 4, 'confirmed');
// 2027 planları (kampaniya)
mkReq('e08', '2027-07-05', 14, 'approved'); mkReq('e08', '2027-10-04', 10, 'manager_approval');
mkReq('e09', '2027-07-12', 14, 'manager_approval', { createdAt: '2026-12-03T09:00:00Z' });   // Aysel ilə toqquşma
mkReq('e10', '2027-07-19', 14, 'hr_review', { payoutOption: 'with_salary' });
mkReq('e11', '2027-08-02', 21, 'approved');
mkReq('e07', '2027-06-07', 14, 'approved'); mkReq('e07', '2027-09-13', 10, 'submitted');
mkReq('e13', '2027-05-03', 14, 'approved'); mkReq('e14', '2027-08-16', 14, 'approved'); mkReq('e15', '2027-08-09', 14, 'manager_approval');
mkReq('e05', '2027-07-26', 21, 'approved'); mkReq('e04', '2027-06-21', 14, 'approved'); mkReq('e04', '2027-11-15', 7, 'draft');
mkReq('e06', '2027-08-02', 14, 'approved'); mkReq('e03', '2027-04-12', 14, 'hr_review'); mkReq('e02', '2027-06-14', 21, 'approved');
mkReq('e01', '2027-08-09', 14, 'manager_approval');

const b2 = db.batch();
for (const o of Object.values(orders)) { const { id, ...d } = o; b2.set(db.collection('orders').doc(id), d); }
for (const r of Object.values(requests)) { const { id, ...d } = r; b2.set(db.collection('leaveRequests').doc(id), d); }
b2.set(db.collection('counters').doc('orders_2026'), { value: 1 });
b2.set(db.collection('adjustments').doc('adj_e16'), { employeeId: 'e16', workYearStart: '2025-05-05', days: 1, reason: 'Əvvəlki işəgötürəndən köçürülmüş istifadə edilməmiş gün (nümunə)', docRef: 'Arayış №12', by: 'seed', byName: 'Hüseynova Leyla', at: now });
await b2.commit();
console.log(`Əmrlər: ${Object.keys(orders).length}, ərizələr: ${Object.keys(requests).length}`);

// ---------- Auth hesabları ----------
for (const [id, , , , , , , , , , roles, login] of E) {
  const email = `${login}@${DOMAIN}`; const e = employees[id];
  let uid;
  try { uid = (await auth.getUserByEmail(email)).uid; await auth.updateUser(uid, { password: PASSWORD, displayName: `${e.firstName} ${e.lastName}` }); }
  catch (err) { uid = (await auth.createUser({ email, password: PASSWORD, displayName: `${e.firstName} ${e.lastName}` })).uid; }
  await db.collection('users').doc(uid).set({ email, employeeId: id, roles: ['employee', ...roles], updatedAt: now });
}
console.log(`Demo hesablar: *@${DOMAIN}, parol: ${PASSWORD}`);
process.exit(0);
