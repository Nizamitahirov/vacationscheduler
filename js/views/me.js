// Şəxsi kabinet
import { get, post } from '../api.js';
import { state, fd, num, toast, ORDER_STATUS, COMP } from '../store.js';
import { StatusPill, ChartBox, Progress } from '../components.js';
import { diffDays } from '../../shared/dates.js';
const { ref, computed, onMounted } = Vue;

export default {
  props: ['params', 'query'], components: { StatusPill, ChartBox, Progress },
  setup(props) {
    const empId = props.query?.emp || state.me.employeeId;
    const camp = state.me.campaigns.find((c) => c.status === 'open' && c.opensAt <= state.me.today && c.closesAt >= state.me.today);
    const year = ref(camp ? camp.year : Number(state.me.today.slice(0, 4)));
    const d = ref(null); const err = ref('');
    const load = async () => { try { d.value = await get(`/balance/${empId}?year=${year.value}`); } catch (e) { err.value = e.message; } };
    onMounted(load);
    const upcoming = computed(() => (d.value?.requests || []).filter((r) => ['approved', 'confirmed', 'ordered'].includes(r.status) && diffDays(state.me.today, r.startDate) >= 0 && diffDays(state.me.today, r.startDate) <= 14));
    const confirm = async (r) => { try { await post(`/requests/${r.id}/action`, { action: 'confirm' }); toast('Təsdiq edildi'); load(); } catch (e) { toast(e.message, 'error'); } };
    const chart = computed(() => d.value && {
      type: 'bar',
      data: { labels: d.value.workYears.map((w) => `${w.start.slice(0, 4)}–${w.end.slice(2, 4)}`), datasets: [
        { label: 'İstifadə', data: d.value.workYears.map((w) => w.used), backgroundColor: '#9CA3AF' },
        { label: 'Təsdiqlənmiş', data: d.value.workYears.map((w) => w.reserved), backgroundColor: '#22C55E' },
        { label: 'Gözləyən', data: d.value.workYears.map((w) => w.pending), backgroundColor: '#F59E0B' },
        { label: 'Qalıq', data: d.value.workYears.map((w) => Math.max(0, w.remaining)), backgroundColor: '#FF7A1F' },
      ] },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } }, plugins: { legend: { position: 'bottom' } } },
    });
    const wyStatus = { closed: ['Bağlı', 'gray'], current: ['Cari', 'green'], future: ['Gələcək', 'blue'] };
    return { d, err, year, load, upcoming, confirm, chart, fd, num, state, ORDER_STATUS, wyStatus, empId, camp, COMP };
  },
  template: `<div>
  <div class="page-head"><div><h1>{{ d ? d.employee.lastName+' '+d.employee.firstName : 'Şəxsi kabinet' }}</h1><div class="muted" v-if="d">{{ d.position?.titleAz }} · İşə qəbul: {{ fd(d.employee.hireDate) }} · Bu gün: {{ fd(state.me.today) }}</div></div>
    <div class="row"><a class="btn" href="#/explain">🧮 Balansım necə formalaşır?</a><a class="btn primary" href="#/request/new">➕ Yeni ərizə</a></div></div>
  <div v-if="err" class="alert error">{{ err }}</div>
  <template v-if="d">
    <div v-for="r in upcoming" :key="r.id" class="alert warning row" style="justify-content:space-between">
      <span>⏰ <b>Vaxtı çatıb:</b> {{ fd(r.startDate) }} tarixində məzuniyyətə çıxmalısınız ({{ r.leaveDays }} gün, işə çıxma: {{ fd(r.returnDate) }}).</span>
      <span class="row"><button v-if="r.status==='approved'" class="btn ok sm" @click="confirm(r)">Təsdiq edirəm, çıxıram</button><a class="btn sm" :href="'#/request/'+r.id">Ətraflı / tarixi dəyiş</a></span>
    </div>
    <div class="grid g4">
      <div class="stat hero"><div class="l">Bu günə olan balans</div><div class="v">{{ num(d.totals.dueToday) }}</div><div class="small">bu günə qədər qazanılmış − istifadə</div></div>
      <div class="stat"><div class="l">Cari balans</div><div class="v">{{ d.totals.current }}</div><div class="small muted">açıq iş illərinin hüququ − istifadə</div></div>
      <div class="stat"><div class="l">İl sonu balansı</div><div class="v" :style="{color: d.totals.yearEnd<0?'var(--danger)':''}">{{ d.totals.yearEnd }}</div><div class="small muted">cari − təsdiqlənmiş ({{ d.totals.reserved }}) − gözləyən ({{ d.totals.pending }})</div></div>
      <div class="stat"><div class="l">Plan faizi {{ d.coverage.year }}</div><div class="v">{{ d.coverage.pct }}%</div><Progress :pct="d.coverage.pct" :limit="d.coverage.limit" /><div class="small muted" style="margin-top:4px">{{ d.coverage.planned }} / {{ d.coverage.base }} gün · limit {{ d.coverage.limit }}%</div></div>
    </div>
    <div v-if="d.coverage.limit && !d.coverage.ok" class="alert warning" style="margin-top:12px">Siz {{ d.coverage.year }} üçün balansınızın <b>{{ d.coverage.pct }}%</b>-ni planlaşdırmısınız. Limit: <b>{{ d.coverage.limit }}%</b>. Limitə çatana qədər müntəzəm xatırlatma alacaqsınız. <a href="#/scheduler">İllik plana keç →</a></div>
    <div style="margin-top:16px">
      <div class="card"><h2>Balans — iş illəri üzrə</h2>
        <div class="table-wrap"><table><thead><tr><th>İş ili</th><th>Status</th><th class="right">Hüquq</th><th class="right">İstifadə</th><th class="right">Təsdiqli</th><th class="right">Gözləyən</th><th class="right">Qalıq</th></tr></thead>
        <tbody><tr v-for="w in d.workYears" :key="w.start" class="click" @click="go('#/explain?wy='+w.start+(empId!==state.me.employeeId?'&emp='+empId:''))"><td class="nowrap">{{ fd(w.start) }} – {{ fd(w.end) }}</td><td><span class="pill" :class="wyStatus[w.status][1]">{{ wyStatus[w.status][0] }}</span></td><td class="right">{{ w.entitlement }}</td><td class="right">{{ w.used }}</td><td class="right">{{ w.reserved }}</td><td class="right">{{ w.pending }}</td><td class="right"><b>{{ w.remaining }}</b><div class="small muted">əsas {{ w.remainingByKind.esas }} · əlavə {{ w.remainingByKind.elave }}</div></td></tr></tbody></table></div>
      </div>
      <div class="card"><h2>Qrafik — iş illəri üzrə</h2><ChartBox :config="chart" :height="220" /></div>
    </div>
    <div class="card"><div class="row" style="justify-content:space-between"><h2>Planlarım və ərizələrim</h2><a href="#/scheduler" class="btn sm">İllik plan</a></div>
      <div class="table-wrap"><table><thead><tr><th>Tarixlər</th><th class="right">Gün</th><th>İşə çıxma</th><th>Ödəniş</th><th>Status</th><th>Əmr</th></tr></thead>
      <tbody><tr v-for="r in d.requests" :key="r.id" class="click" @click="go('#/request/'+r.id)"><td class="nowrap">{{ fd(r.startDate) }} – {{ fd(r.endDate) }}</td><td class="right">{{ r.leaveDays }}</td><td>{{ fd(r.returnDate) }}</td><td class="small">{{ r.payoutOption==='with_salary'?'Ay sonu maaşla':'Məzuniyyətdən əvvəl' }}</td><td><StatusPill :s="r.status" /></td><td>{{ r.orderNumber || '' }}</td></tr>
      <tr v-if="!d.requests.length"><td colspan="6" class="muted">Hələ ərizə yoxdur</td></tr></tbody></table></div>
    </div>
    <div class="card"><h2>Əmrlərim</h2>
      <div class="table-wrap"><table><thead><tr><th>№</th><th>Tarix</th><th>Məzuniyyət</th><th class="right">Gün</th><th>Silinmə (iş ili / növ)</th><th>Status</th></tr></thead>
      <tbody><tr v-for="o in d.orders" :key="o.id" class="click" @click="go('#/order/'+o.id)"><td class="nowrap"><b>{{ o.number }}</b><div v-if="o.type==='cancel'" class="small muted">ləğv əmri</div></td><td>{{ fd(o.date) }}</td><td class="nowrap">{{ fd(o.startDate) }} – {{ fd(o.endDate) }}</td><td class="right">{{ o.leaveDays }}</td>
        <td class="small"><div v-for="(x,i) in o.deductions||[]" :key="i">{{ x.wyStart?.slice(0,4) }}–{{ (x.wyEnd||'').slice(0,4) }} iş ili: {{ x.days }} gün ({{ x.component==='base'?'əsas':'əlavə — '+COMP[x.component] }})</div></td>
        <td><span class="pill" :class="(ORDER_STATUS[o.status]||[])[1]">{{ (ORDER_STATUS[o.status]||[o.status])[0] }}</span></td></tr>
      <tr v-if="!d.orders.length"><td colspan="6" class="muted">Əmr yoxdur</td></tr></tbody></table></div>
    </div>
  </template></div>`,
};
