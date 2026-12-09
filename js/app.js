// js/app.js — Vue tətbiqi, hash router, layout
import { onAuth, login, logout, resetPassword } from './auth.js';
import { get } from './api.js';
import { state, setMe, t, has, isHr, seesAll, setTheme, setLang, toast, ROLE_LABELS, empName } from './store.js';
import { Chatbot } from './chatbot.js';
import Me from './views/me.js';
import Explain from './views/explain.js';
import RequestView from './views/request.js';
import Scheduler from './views/scheduler.js';
import Team from './views/team.js';
import Approvals from './views/approvals.js';
import Tracking from './views/tracking.js';
import Orders from './views/orders.js';
import OrderView from './views/order.js';
import Calc from './views/calc.js';
import Org from './views/org.js';
import Employees from './views/employees.js';
import EmployeeView from './views/employee.js';
import CalendarView from './views/calendar.js';
import Settings from './views/settings.js';
import Notifications from './views/notifications.js';
import Audit from './views/audit.js';

const { createApp, ref, computed, onMounted } = Vue;

const ROUTES = [
  { path: 'me', comp: Me }, { path: 'explain', comp: Explain }, { path: 'request/new', comp: RequestView }, { path: 'request/:id', comp: RequestView },
  { path: 'scheduler', comp: Scheduler }, { path: 'team', comp: Team }, { path: 'approvals', comp: Approvals }, { path: 'tracking', comp: Tracking },
  { path: 'orders', comp: Orders }, { path: 'order/:id', comp: OrderView }, { path: 'calc', comp: Calc }, { path: 'org', comp: Org },
  { path: 'employees', comp: Employees }, { path: 'employee/:id', comp: EmployeeView }, { path: 'calendar', comp: CalendarView },
  { path: 'settings', comp: Settings }, { path: 'notifications', comp: Notifications }, { path: 'audit', comp: Audit },
];
function match(hash) {
  const [p, qs] = (hash.replace(/^#\/?/, '') || 'me').split('?');
  for (const r of ROUTES) {
    const keys = []; const re = new RegExp('^' + r.path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    const m = p.match(re); if (m) return { comp: r.comp, path: r.path, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), query: Object.fromEntries(new URLSearchParams(qs || '')) };
  }
  return { comp: Me, path: 'me', params: {}, query: {} };
}

const Login = {
  setup() {
    const email = ref(''); const password = ref(''); const busy = ref(false); const err = ref('');
    const submit = async () => { busy.value = true; err.value = ''; try { await login(email.value, password.value); } catch (e) { err.value = /invalid|wrong|not-found|credential/i.test(e.code || e.message) ? 'E-poçt və ya parol səhvdir' : e.message; } busy.value = false; };
    const reset = async () => { if (!email.value) { err.value = 'Əvvəlcə e-poçtu yazın'; return; } try { await resetPassword(email.value); toast('Parol bərpası linki e-poçta göndərildi'); } catch (e) { err.value = e.message; } };
    return { email, password, busy, err, submit, reset };
  },
  template: `<div class="login-wrap"><form class="login-card" @submit.prevent="submit">
    <div class="brand" style="margin-bottom:18px"><div class="logo">V</div><div>Vacation Scheduler<div class="small muted" style="font-weight:500">Məzuniyyətlərin idarə edilməsi</div></div></div>
    <label class="f">E-poçt<input v-model="email" type="email" autocomplete="username" required></label>
    <label class="f" style="margin-top:10px">Parol<input v-model="password" type="password" autocomplete="current-password" required></label>
    <div v-if="err" class="alert error" style="margin-top:10px">{{ err }}</div>
    <button class="btn primary" style="width:100%;justify-content:center;margin-top:16px" :disabled="busy">{{ busy ? 'Gözləyin…' : 'Daxil ol' }}</button>
    <button type="button" class="btn link small" style="margin-top:8px" @click="reset">Parolu unutmusunuz?</button>
  </form></div>`,
};

const App = {
  components: { Login, Chatbot },
  setup() {
    const route = ref(match(location.hash));
    window.addEventListener('hashchange', () => { route.value = match(location.hash); state.sidebar = false; window.scrollTo(0, 0); });
    const loadMe = async () => { try { setMe(await get('/me')); state.error = null; } catch (e) { state.error = e.message; } state.loading = false; };
    onMounted(() => onAuth(async (u) => { state.user = u; state.me = null; if (u) { state.loading = true; await loadMe(); } else state.loading = false; }));
    window.__reloadMe = loadMe;
    const nav = computed(() => {
      if (!state.me) return [];
      const items = [
        { sect: t('main') }, { to: 'me', label: t('me'), icon: '🏠' }, { to: 'explain', label: t('explain'), icon: '🧮' }, { to: 'scheduler', label: t('scheduler'), icon: '🗓️' },
        { to: 'request/new', label: t('request'), icon: '➕' }, { to: 'team', label: t('team'), icon: '👥' }, { to: 'orders', label: t('orders'), icon: '📄' }, { to: 'calc', label: t('calc'), icon: '💰' },
        { to: 'calendar', label: t('calendar'), icon: '📅' }, { to: 'org', label: t('org'), icon: '🏢' }, { to: 'notifications', label: t('notifications'), icon: '🔔' },
      ];
      if (has('line_manager', 'hr', 'hr_admin') || seesAll()) items.push({ sect: t('mgmt') });
      if (has('line_manager', 'hr', 'hr_admin')) items.push({ to: 'approvals', label: t('approvals'), icon: '✅' });
      if (has('line_manager') || seesAll()) items.push({ to: 'tracking', label: t('tracking'), icon: '📊' });
      if (seesAll()) items.push({ to: 'employees', label: t('employees'), icon: '🧑‍💼' });
      if (has('hr_admin', 'viewer')) items.push({ sect: t('admin') });
      if (has('hr_admin')) items.push({ to: 'settings', label: t('settings'), icon: '⚙️' });
      if (has('hr_admin', 'viewer')) items.push({ to: 'audit', label: t('audit'), icon: '🛡️' });
      return items;
    });
    const isActive = (to) => route.value.path === to || (to === 'request/new' && route.value.path === 'request/:id' && false);
    const doLogout = async () => { await logout(); location.hash = '#/me'; };
    return { state, route, nav, isActive, doLogout, setTheme, setLang, t, ROLE_LABELS, empName };
  },
  template: `
  <div v-if="state.loading" style="padding:40px">Yüklənir…</div>
  <Login v-else-if="!state.user" />
  <div v-else-if="state.error" class="login-wrap"><div class="login-card"><h2>Giriş mümkün olmadı</h2><div class="alert error">{{ state.error }}</div><button class="btn" @click="doLogout">{{ t('logout') }}</button></div></div>
  <template v-else-if="state.me">
    <header class="topbar">
      <button class="btn sm menu-btn" @click="state.sidebar=!state.sidebar">☰</button>
      <a href="#/me" class="brand" style="color:inherit;text-decoration:none"><div class="logo">V</div><span class="hide-sm">Vacation Scheduler</span></a>
      <div class="spacer"></div>
      <a href="#/notifications" class="btn sm bell" title="Bildirişlər">🔔<span v-if="state.unread" class="dot">{{ state.unread }}</span></a>
      <button class="btn sm" @click="setLang(state.lang==='az'?'en':'az')">{{ state.lang==='az'?'EN':'AZ' }}</button>
      <button class="btn sm" @click="setTheme(state.theme==='dark'?'light':'dark')">{{ state.theme==='dark'?'☀️':'🌙' }}</button>
      <div class="hide-sm small" style="text-align:right;line-height:1.2"><b>{{ empName(state.me.employeeId) }}</b><br><span class="muted">{{ state.me.roles.filter(r=>r!=='employee').map(r=>ROLE_LABELS[r]).join(', ') || ROLE_LABELS.employee }}</span></div>
      <button class="btn sm" @click="doLogout">{{ t('logout') }}</button>
    </header>
    <div class="layout">
      <nav class="sidebar" :class="{open: state.sidebar}">
        <template v-for="(n,i) in nav" :key="i">
          <div v-if="n.sect" class="sect">{{ n.sect }}</div>
          <a v-else :href="'#/'+n.to" :class="{active: route.path===n.to}"><span>{{ n.icon }}</span>{{ n.label }}</a>
        </template>
      </nav>
      <main class="main"><component :is="route.comp" :key="location_key()" :params="route.params" :query="route.query" /></main>
    </div>
    <Chatbot />
    <div class="toast-wrap"><div v-for="x in state.toasts" :key="x.id" class="toast" :class="x.type">{{ x.msg }}</div></div>
  </template>`,
  methods: { location_key() { return location.hash; } },
};

window.addEventListener('unhandledrejection', (e) => { const m = e.reason?.message || String(e.reason); if (m) toast(m, 'error'); });
const app = createApp(App);
app.config.globalProperties.go = (h) => { location.hash = h; };
app.config.globalProperties.reloadMe = () => window.__reloadMe && window.__reloadMe();
app.config.globalProperties.location = { get hash() { return location.hash; } };
app.mount('#app');
