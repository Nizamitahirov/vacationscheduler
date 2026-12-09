// İllik plan (Vacation Scheduler)
import { get } from '../api.js';
import { state, fd, monthName } from '../store.js';
import { StatusPill, Progress } from '../components.js';
import { addDays, dow } from '../../shared/dates.js';
const { ref, computed, onMounted } = Vue;

export default {
  props: ['params', 'query'], components: { StatusPill, Progress },
  setup() {
    const camp = state.me.campaigns.filter((c) => c.status === 'open').sort((a, b) => b.year - a.year)[0];
    const year = ref(camp ? camp.year : Number(state.me.today.slice(0, 4)));
    const d = ref(null); const team = ref(null);
    const load = async () => {
      d.value = await get(`/balance/${state.me.employeeId}?year=${year.value}`);
      team.value = await get(`/team?from=${year.value}-01-01&to=${year.value}-12-31`);
    };
    onMounted(load);
    const cal = state.cal;
    const months = computed(() => Array.from({ length: 12 }, (_, m) => {
      const first = `${year.value}-${String(m + 1).padStart(2, '0')}-01`;
      const pad = (dow(first) + 6) % 7; const cells = Array(pad).fill(null);
      for (let d0 = first; d0.slice(5, 7) === first.slice(5, 7); d0 = addDays(d0, 1)) cells.push(d0);
      return { m, cells };
    }));
    const myReqs = computed(() => (d.value?.requests || []).filter((r) => !['cancelled', 'rejected', 'superseded'].includes(r.status)));
    const cls = (day) => {
      const c = [];
      const i = cal.info(day);
      if (i && ['holiday', 'mourning'].includes(i.type)) c.push('hol'); else if (i && i.type === 'nonworking_transfer') c.push('tr'); else if (i && i.type === 'working_transfer') c.push('wt'); else if (cal.isWeekend(day)) c.push('we');
      const r = myReqs.value.find((x) => x.startDate <= day && day <= x.endDate);
      if (r) c.push(['approved', 'confirmed', 'ordered', 'in_progress', 'completed'].includes(r.status) ? 'lv' : 'lvp');
      if (day === state.me.today) c.push('today');
      return c;
    };
    const title = (day) => { const i = cal.info(day); const r = myReqs.value.find((x) => x.startDate <= day && day <= x.endDate); const others = (team.value?.entries || []).filter((e) => e.employeeId !== state.me.employeeId && e.startDate <= day && day <= e.endDate).map((e) => state.me.directory.find((x) => x.id === e.employeeId)?.firstName); return [fd(day), i?.nameAz, r ? 'Mənim məzuniyyətim' : '', others.length ? 'Komandada: ' + others.join(', ') : ''].filter(Boolean).join(' · '); };
    const teamCount = (day) => (team.value?.entries || []).filter((e) => e.employeeId !== state.me.employeeId && e.startDate <= day && day <= e.endDate && e.status !== 'draft').length;
    const pick = (day) => { if (!day) return; location.hash = `#/request/new?start=${day}`; };
    const yearReqs = computed(() => myReqs.value.filter((r) => r.startDate.startsWith(String(year.value))));
    return { year, d, months, cls, title, pick, camp, yearReqs, fd, monthName, load, teamCount, state };
  },
  template: `<div>
  <div class="page-head"><div><h1>İllik məzuniyyət planı</h1><div class="muted" v-if="camp">{{ camp.year }} planlaşdırma kampaniyası: {{ fd(camp.opensAt) }} – {{ fd(camp.closesAt) }} · limit {{ camp.coverageLimitPct }}%</div></div>
    <div class="row"><button class="btn sm" @click="year--; load()">‹</button><b>{{ year }}</b><button class="btn sm" @click="year++; load()">›</button><a class="btn primary" href="#/request/new">➕ Hissə əlavə et</a></div></div>
  <div v-if="d" class="grid g3">
    <div class="stat"><div class="l">Plan faizi {{ year }}</div><div class="v">{{ d.coverage.pct }}%</div><Progress :pct="d.coverage.pct" :limit="d.coverage.limit" /><div class="small muted" style="margin-top:4px">{{ d.coverage.planned }} / {{ d.coverage.base }} gün planlaşdırılıb</div></div>
    <div class="stat"><div class="l">Planlaşdırıla bilən (il sonu qalıq)</div><div class="v">{{ d.totals.yearEnd }}</div><div class="small muted">gün</div></div>
    <div class="stat"><div class="l">Qayda</div><div class="small" style="margin-top:6px">Hər iş ili üzrə ən azı <b>bir hissə ≥ 14 gün</b>. Qeyri-iş günündən başlamaq olmaz. Balans mənfiyə düşə bilməz.</div></div>
  </div>
  <div v-if="d && d.coverage.limit && !d.coverage.ok" class="alert warning" style="margin-top:12px">Limitə çatmaq üçün ən azı <b>{{ Math.max(0, Math.ceil(d.coverage.base*d.coverage.limit/100) - d.coverage.planned) }}</b> gün də planlaşdırın.</div>
  <div class="card" style="margin-top:16px">
    <div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">{{ year }} təqvimi</h2>
      <div class="legend"><span><i style="background:#22C55E"></i>Təsdiqlənmiş</span><span><i style="background:#F59E0B"></i>Gözləyən/qaralama</span><span><i style="background:var(--holiday)"></i>Bayram</span><span><i style="background:#FFE4CC"></i>Köçürülmüş istirahət</span><span><i style="background:var(--weekend)"></i>Həftəsonu</span><span>• komandada məzuniyyət</span></div></div>
    <div class="small muted" style="margin-bottom:8px">Başlama gününə klikləyin — ərizə forması açılacaq.</div>
    <div class="months">
      <div v-for="mm in months" :key="mm.m" class="month"><div class="mh">{{ monthName(mm.m) }}</div>
        <div class="days"><div v-for="w in ['B.e','Ç.a','Ç','C.a','C','Ş','B']" :key="w" class="small muted center">{{ w }}</div>
          <div v-for="(day,i) in mm.cells" :key="i" class="d" :class="day?cls(day):''" :title="day?title(day):''" @click="pick(day)">{{ day ? Number(day.slice(8)) : '' }}<span v-if="day && teamCount(day)" style="display:block;line-height:4px;font-size:9px">{{ '•'.repeat(Math.min(3,teamCount(day))) }}</span></div></div>
      </div>
    </div>
  </div>
  <div class="card"><h2>{{ year }} üzrə hissələrim</h2>
    <table><thead><tr><th>Tarixlər</th><th class="right">Gün</th><th>Status</th></tr></thead>
    <tbody><tr v-for="r in yearReqs" :key="r.id" class="click" @click="go('#/request/'+r.id)"><td>{{ fd(r.startDate) }} – {{ fd(r.endDate) }}</td><td class="right">{{ r.leaveDays }}<span v-if="r.leaveDays>=14" class="pill green" style="margin-left:6px">14+</span></td><td><StatusPill :s="r.status" /></td></tr>
    <tr v-if="!yearReqs.length"><td colspan="3" class="muted">Bu il üçün hələ plan yoxdur</td></tr></tbody></table>
  </div></div>`,
};
