// İcra və izləmə dashboard
import { get } from '../api.js';
import { state, fd, num, empName, ouName, statusLabel } from '../store.js';
import { StatusPill, ChartBox, Progress, exportXlsx } from '../components.js';
const { ref, computed, onMounted } = Vue;
export default {
  props: ['params', 'query'], components: { StatusPill, ChartBox, Progress },
  setup() {
    const camp = state.me.campaigns.filter((c) => c.status === 'open').sort((a, b) => b.year - a.year)[0];
    const year = ref(camp ? camp.year : Number(state.me.today.slice(0, 4)));
    const d = ref(null); const tab = ref('people'); const q = ref(''); const status = ref(''); const below = ref(false);
    const load = async () => { d.value = await get(`/tracking?year=${year.value}`); };
    onMounted(load);
    const rows = computed(() => (d.value?.rows || []).filter((r) => (!q.value || r.name.toLowerCase().includes(q.value.toLowerCase())) && (!below.value || (d.value.limit && r.coveragePct < d.value.limit))).sort((a, b) => a.coveragePct - b.coveragePct));
    const reqs = computed(() => (d.value?.requests || []).filter((r) => (!status.value || r.status === status.value) && (!q.value || r.employeeName.toLowerCase().includes(q.value.toLowerCase())) && r.startDate.startsWith(String(year.value))).sort((a, b) => (a.startDate < b.startDate ? -1 : 1)));
    const chart = computed(() => d.value && { type: 'bar', data: { labels: ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'İyn', 'İyl', 'Avq', 'Sen', 'Okt', 'Noy', 'Dek'], datasets: [{ label: 'Məzuniyyət günləri', data: d.value.byMonth, backgroundColor: '#FF7A1F', borderRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } } });
    const dist = computed(() => { if (!d.value) return null; const b = [0, 0, 0, 0, 0]; for (const r of d.value.rows) b[Math.min(4, Math.floor(r.coveragePct / 25))]++; return { type: 'doughnut', data: { labels: ['0–25%', '25–50%', '50–75%', '75–100%', '100%+'], datasets: [{ data: b, backgroundColor: ['#E4202E', '#FF7A1F', '#F59E0B', '#22C55E', '#14B8A6'] }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } } }; });
    const xls = () => {
      if (tab.value === 'people') exportXlsx(`plan-faizi-${year.value}`, rows.value.map((r) => ({ 'Əməkdaş': r.name, 'Bölmə': ouName(r.orgUnitId), 'Rəhbər': empName(r.lineManagerId), 'Bu günə balans': r.totals.dueToday, 'Cari balans': r.totals.current, 'İl sonu balansı': r.totals.yearEnd, 'Planlaşdırılıb': r.planned, 'Baza': r.base, 'Plan %': r.coveragePct, 'Köhnə qalıq iş ili': r.oldestOpenWorkYear || '' })));
      else exportXlsx(`erizeler-${year.value}`, reqs.value.map((r) => ({ 'Əməkdaş': r.employeeName, 'Başlama': r.startDate, 'Bitmə': r.endDate, 'İşə çıxma': r.returnDate, 'Gün': r.leaveDays, 'Status': statusLabel(r.status), 'Əmr': r.orderNumber || '', 'Ödəniş': r.payoutOption })));
    };
    return { year, d, load, tab, q, status, below, rows, reqs, chart, dist, xls, fd, num, empName, ouName, state };
  },
  template: `<div>
  <div class="page-head"><div><h1>İcra və izləmə</h1><div class="muted">Bütün planların icrası, plan faizi, əmrlər və ödənişlər</div></div>
    <div class="row"><button class="btn sm" @click="year--;load()">‹</button><b>{{ year }}</b><button class="btn sm" @click="year++;load()">›</button><button class="btn" @click="xls">⬇ Excel</button></div></div>
  <template v-if="d">
  <div class="grid g4">
    <div class="stat hero"><div class="l">Limitdən aşağı plan</div><div class="v">{{ d.kpi.belowLimit }} / {{ d.kpi.employees }}</div><div class="small">limit {{ d.limit }}%</div></div>
    <div class="stat"><div class="l">Təsdiq gözləyir</div><div class="v">{{ d.kpi.pendingApprovals }}</div></div>
    <div class="stat"><div class="l">Bu gün məzuniyyətdə</div><div class="v">{{ d.kpi.onLeaveToday }}</div></div>
    <div class="stat"><div class="l">Əmr imza / ödəniş gözləyir</div><div class="v">{{ d.kpi.ordersAwaitingSignature }} / {{ d.kpi.awaitingPayment }}</div></div>
  </div>
  <div class="grid g4" style="margin-top:12px">
    <div class="stat"><div class="l">Köhnə qalığı olan</div><div class="v">{{ d.kpi.oldBalances }}</div><div class="small muted">bağlı iş illərində istifadə olunmamış gün</div></div>
    <div class="stat"><div class="l">Mənfi balans</div><div class="v" :style="{color:d.kpi.negative?'var(--danger)':'var(--success)'}">{{ d.kpi.negative }}</div></div>
  </div>
  <div class="grid g2" style="margin-top:16px"><div class="card"><h2>Aylar üzrə məzuniyyət günləri</h2><ChartBox :config="chart" :height="220" /></div><div class="card"><h2>Plan faizinin paylanması</h2><ChartBox :config="dist" :height="220" /></div></div>
  <div class="card">
    <div class="tabs"><button :class="{active:tab==='people'}" @click="tab='people'">Əməkdaşlar üzrə</button><button :class="{active:tab==='requests'}" @click="tab='requests'">Ərizələr / planlar</button></div>
    <div class="row" style="margin-bottom:10px"><input v-model="q" placeholder="Axtar…">
      <label v-if="tab==='people'" class="row small"><input type="checkbox" v-model="below"> Yalnız limitdən aşağı</label>
      <select v-if="tab==='requests'" v-model="status"><option value="">Bütün statuslar</option><option v-for="s in ['draft','hr_review','manager_approval','approved','confirmed','ordered','in_progress','completed','returned','rejected','cancelled']" :key="s" :value="s">{{ s }}</option></select></div>
    <div class="table-wrap" v-if="tab==='people'"><table><thead><tr><th>Əməkdaş</th><th>Bölmə</th><th class="right">Bu günə</th><th class="right">Cari</th><th class="right">İl sonu</th><th style="min-width:160px">Plan faizi</th><th>Köhnə qalıq</th></tr></thead>
      <tbody><tr v-for="r in rows" :key="r.employeeId" class="click" @click="go('#/employee/'+r.employeeId)"><td><b>{{ r.name }}</b><div class="small muted">{{ empName(r.lineManagerId) }}</div></td><td class="small">{{ ouName(r.orgUnitId) }}</td><td class="right">{{ num(r.totals.dueToday) }}</td><td class="right">{{ r.totals.current }}</td><td class="right">{{ r.totals.yearEnd }}</td><td><Progress :pct="r.coveragePct" :limit="d.limit" /><div class="small">{{ r.coveragePct }}% ({{ r.planned }}/{{ r.base }})</div></td><td class="small">{{ r.oldestOpenWorkYear ? fd(r.oldestOpenWorkYear)+' iş ili' : '' }}</td></tr></tbody></table></div>
    <div class="table-wrap" v-else><table><thead><tr><th>Əməkdaş</th><th>Tarixlər</th><th class="right">Gün</th><th>Status</th><th>Əmr</th><th>Ödəniş</th></tr></thead>
      <tbody><tr v-for="r in reqs" :key="r.id" class="click" @click="go('#/request/'+r.id)"><td>{{ r.employeeName }}</td><td class="nowrap">{{ fd(r.startDate) }} – {{ fd(r.endDate) }}</td><td class="right">{{ r.leaveDays }}</td><td><StatusPill :s="r.status" /></td><td>{{ r.orderNumber || '' }}</td><td class="small">{{ r.payoutOption==='with_salary'?'ay sonu':'əvvəl' }}</td></tr></tbody></table></div>
  </div></template></div>`,
};
