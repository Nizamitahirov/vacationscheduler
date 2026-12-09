// js/store.js — sessiya, formatlar, i18n
import { STATUS_LABELS, STATUS_COLORS } from '../shared/workflow.js';
import { makeCalendar } from '../shared/calendar.js';
const { reactive } = Vue;

export const state = reactive({ user: null, me: null, loading: true, error: null, toasts: [], lang: localStorage.getItem('lang') || 'az', theme: localStorage.getItem('theme') || 'light', unread: 0, cal: null, sidebar: false });

export function setMe(me) {
  state.me = me; state.unread = me.unread;
  state.cal = makeCalendar(me.calendars, { excludeFromLeaveTypes: me.settings.excludeFromLeaveTypes });
}
export const has = (...roles) => !!state.me && roles.some((r) => state.me.roles.includes(r));
export const isHr = () => has('hr', 'hr_admin');
export const seesAll = () => has('hr', 'hr_admin', 'viewer', 'payroll');

export function toast(msg, type = 'info') { const id = Math.random(); state.toasts.push({ id, msg, type }); setTimeout(() => { const i = state.toasts.findIndex((t) => t.id === id); if (i >= 0) state.toasts.splice(i, 1); }, type === 'error' ? 7000 : 3500); }
export function setTheme(t) { state.theme = t; localStorage.setItem('theme', t); document.documentElement.dataset.theme = t; }
export function setLang(l) { state.lang = l; localStorage.setItem('lang', l); document.documentElement.lang = l; }
setTheme(state.theme);

const MONTHS_AZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (m) => (state.lang === 'az' ? MONTHS_AZ : MONTHS_EN)[m];
export function fd(s) { if (!s) return '—'; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return state.lang === 'az' ? `${d} ${MONTHS_AZ[m - 1]} ${y}` : `${d} ${MONTHS_EN[m - 1]} ${y}`; }
export function fdt(s) { if (!s) return '—'; const d = new Date(s); return `${fd(new Date(d.getTime() + 4 * 3600000).toISOString().slice(0, 10))}, ${new Date(d.getTime() + 4 * 3600000).toISOString().slice(11, 16)}`; }
export function money(x) { if (x == null || isNaN(x)) return '—'; return new Intl.NumberFormat(state.lang === 'az' ? 'az-AZ' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x) + ' AZN'; }
export function num(x) { if (x == null) return '—'; return new Intl.NumberFormat(state.lang === 'az' ? 'az-AZ' : 'en-US', { maximumFractionDigits: 2 }).format(x); }
export const statusLabel = (s) => (state.lang === 'az' ? STATUS_LABELS[s] : EN_STATUS[s]) || s;
export const statusColor = (s) => STATUS_COLORS[s] || 'gray';
const EN_STATUS = { draft: 'Draft', submitted: 'Submitted', hr_review: 'HR review', returned: 'Returned', manager_approval: 'Manager approval', approved: 'Approved', rejected: 'Rejected', confirmed: 'Confirmed', ordered: 'Ordered', in_progress: 'On leave', completed: 'Completed', cancelled: 'Cancelled', superseded: 'Superseded' };
export const ORDER_STATUS = { pending_signature: ['İmza gözləyir', 'amber'], signed: ['İmzalanıb', 'blue'], paid: ['Ödənilib', 'green'], executed: ['İcra olunub', 'gray'], cancelled: ['Ləğv edilib', 'red'] };
export const ROLE_LABELS = { employee: 'Əməkdaş', line_manager: 'Line Manager', hr: 'HR mütəxəssisi', hr_admin: 'HR Admin', payroll: 'Mühasibat', viewer: 'Rəhbərlik / Auditor', sys_admin: 'Sistem admin' };
export const empName = (id) => { const e = state.me?.directory.find((x) => x.id === id); return e ? `${e.lastName} ${e.firstName}` : '—'; };
export const posName = (id) => state.me?.positions[id]?.titleAz || '—';
export const ouName = (id) => state.me?.orgUnits.find((o) => o.id === id)?.nameAz || '—';
export const COMP = { base: 'Əsas', position_extra: 'Vəzifə əlavəsi', seniority: 'Staj əlavəsi', social: 'Sosial əlavə', collective: 'Kollektiv müqavilə', other: 'Digər əlavə', adjustment: 'HR düzəlişi' };
export const compKind = (c) => (c === 'base' ? 'əsas' : 'əlavə');

const DICT = {
  az: { me: 'Şəxsi kabinet', explain: 'Balansım necə formalaşır', scheduler: 'İllik plan', request: 'Yeni ərizə', team: 'Komanda təqvimi', approvals: 'Təsdiqlər', tracking: 'İcra və izləmə', orders: 'Əmrlər', calc: 'Kalkulyatorlar', org: 'Org struktur', employees: 'Əməkdaşlar', calendar: 'İstehsalat təqvimi', settings: 'Ayarlar', audit: 'Audit', notifications: 'Bildirişlər', logout: 'Çıxış', main: 'Əsas', mgmt: 'İdarəetmə', admin: 'Admin' },
  en: { me: 'My space', explain: 'How my balance works', scheduler: 'Annual plan', request: 'New request', team: 'Team calendar', approvals: 'Approvals', tracking: 'Tracking', orders: 'Orders', calc: 'Calculators', org: 'Org structure', employees: 'Employees', calendar: 'Work calendar', settings: 'Settings', audit: 'Audit', notifications: 'Notifications', logout: 'Log out', main: 'Main', mgmt: 'Management', admin: 'Admin' },
};
export const t = (k) => DICT[state.lang]?.[k] || DICT.az[k] || k;
