// Komanda təqvimi (Gantt + heatmap)
import { get } from '../api.js';
import { state, fd, monthName, seesAll, statusColor, statusLabel } from '../store.js';
import { addDays, addMonths, diffDays } from '../../shared/dates.js';
const { ref, computed, onMounted } = Vue;
export default {
  props: ['params', 'query'],
  setup() {
    const from = ref(state.me.today.slice(0, 7) + '-01'); const span = ref(2);
    const d = ref(null); const orgUnitId = ref(''); const managerId = ref('');
    const to = computed(() => addDays(addMonths(from.value, span.value), -1));
    const load = async () => { d.value = await get(`/team?from=${from.value}&to=${to.value}${orgUnitId.value ? '&orgUnitId=' + orgUnitId.value : ''}${managerId.value ? '&managerId=' + managerId.value : ''}`); };
    onMounted(load);
    const days = computed(() => { const out = []; for (let x = from.value; x <= to.value; x = addDays(x, 1)) out.push(x); return out; });
    const cell = (empId, day) => d.value.entries.find((e) => e.employeeId === empId && e.startDate <= day && day <= e.endDate);
    const dayCls = (day) => { const i = state.cal.info(day); if (i && ['holiday', 'mourning', 'nonworking_transfer'].includes(i.type)) return 'hol'; return state.cal.isWeekend(day) ? 'we' : ''; };
    const heat = (day) => d.value.entries.filter((e) => e.status !== 'draft' && e.startDate <= day && day <= e.endDate).length;
    const heatStyle = (n) => { if (!n || !d.value) return {}; const p = n / Math.max(1, d.value.employees.length); return { background: `rgba(228,32,46,${Math.min(0.85, 0.15 + p * 1.5)})`, color: p > 0.3 ? '#fff' : 'inherit' }; };
    const shift = (n) => { from.value = addMonths(from.value, n); load(); };
    const managers = computed(() => { const ids = new Set(state.me.directory.map((e) => e.lineManagerId).filter(Boolean)); return state.me.directory.filter((e) => ids.has(e.id)); });
    const conflicts = computed(() => {
      if (!d.value) return [];
      const out = []; const es = d.value.entries.filter((e) => e.status !== 'draft');
      for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
        const a = es[i], b = es[j]; if (a.employeeId === b.employeeId) continue;
        const ea = state.me.directory.find((x) => x.id === a.employeeId), eb = state.me.directory.find((x) => x.id === b.employeeId);
        if (ea?.lineManagerId !== eb?.lineManagerId) continue;
        if (a.startDate <= b.endDate && b.startDate <= a.endDate) out.push({ a, b, ea, eb, from: a.startDate > b.startDate ? a.startDate : b.startDate, to: a.endDate < b.endDate ? a.endDate : b.endDate });
      }
      return out;
    });
    return { from, to, span, d, days, cell, dayCls, heat, heatStyle, shift, load, orgUnitId, managerId, managers, conflicts, state, fd, monthName, seesAll, statusColor, statusLabel };
  },
  template: `<div>
  <div class="page-head"><div><h1>Komanda təqvimi</h1><div class="muted">Komandada eyni tarixlərdə kim məzuniyyətdədir · {{ fd(from) }} – {{ fd(to) }}</div></div>
    <div class="row"><button class="btn sm" @click="shift(-1)">‹</button><button class="btn sm" @click="shift(1)">›</button>
      <select v-model.number="span" @change="load"><option :value="1">1 ay</option><option :value="2">2 ay</option><option :value="3">3 ay</option><option :value="6">6 ay</option></select>
      <select v-if="seesAll() || state.me.roles.includes('line_manager')" v-model="orgUnitId" @change="load"><option value="">Bütün bölmələr</option><option v-for="o in state.me.orgUnits" :key="o.id" :value="o.id">{{ o.nameAz }}</option></select>
      <select v-if="seesAll()" v-model="managerId" @change="load"><option value="">Bütün komandalar</option><option v-for="m in managers" :key="m.id" :value="m.id">{{ m.lastName }} {{ m.firstName }} komandası</option></select>
    </div></div>
  <div class="legend" style="margin-bottom:8px"><span><i style="background:#22C55E"></i>Təsdiqlənmiş</span><span><i style="background:#F59E0B"></i>Təsdiq gözləyir</span><span><i style="background:#14B8A6"></i>Əmr verilib</span><span><i style="background:#8B5CF6"></i>Məzuniyyətdə</span><span><i style="background:var(--holiday)"></i>Bayram</span><span><i style="background:var(--weekend)"></i>Həftəsonu</span></div>
  <div v-if="d" class="gantt card" style="padding:0">
    <table>
      <thead><tr><th class="name">Əməkdaş</th><th v-for="day in days" :key="day" :class="dayCls(day)" :title="fd(day)">{{ Number(day.slice(8)) }}<div v-if="day.endsWith('-01')" style="font-size:9px">{{ monthName(Number(day.slice(5,7))-1).slice(0,3) }}</div></th></tr></thead>
      <tbody>
        <tr v-for="e in d.employees" :key="e.id"><td class="name" :style="e.id===state.me.employeeId?'font-weight:700':''">{{ e.lastName }} {{ e.firstName }}</td>
          <td v-for="day in days" :key="day" :class="dayCls(day)"><a v-if="cell(e.id,day)" :href="cell(e.id,day).id?'#/request/'+cell(e.id,day).id:null"><div class="bar" :class="[ {approved:'green',confirmed:'green',ordered:'teal',in_progress:'purple',completed:'gray',draft:'gray'}[cell(e.id,day).status] || 'amber', e.id===state.me.employeeId?'me':'']" :title="statusLabel(cell(e.id,day).status)+': '+fd(cell(e.id,day).startDate)+' – '+fd(cell(e.id,day).endDate)"></div></a></td></tr>
        <tr class="heat"><td class="name">Eyni gündə məzuniyyətdə</td><td v-for="day in days" :key="day" :style="heatStyle(heat(day))">{{ heat(day) || '' }}</td></tr>
      </tbody>
    </table>
  </div>
  <div class="card" v-if="conflicts.length"><h2>Toqquşmalar (eyni komanda, üst-üstə düşən tarixlər)</h2>
    <div v-for="(c,i) in conflicts" :key="i" class="alert warning">{{ c.ea?.lastName }} {{ c.ea?.firstName }} ↔ {{ c.eb?.lastName }} {{ c.eb?.firstName }}: {{ fd(c.from) }} – {{ fd(c.to) }}</div>
  </div></div>`,
};
