// Əməkdaşın məzuniyyət profili (HR / LM görünüşü) + balans düzəlişi
import { get, post } from '../api.js';
import { state, fd, num, toast, isHr, posName, ouName, empName, COMP, seesAll } from '../store.js';
import { StatusPill, Modal, Progress } from '../components.js';
import { EmployeeForm } from './employees.js';
const { ref, onMounted } = Vue;
export default {
  props: ['params', 'query'], components: { StatusPill, Modal, Progress, EmployeeForm },
  setup(props) {
    const d = ref(null); const err = ref(''); const adj = ref(null); const edit = ref(null);
    const load = async () => { try { d.value = await get(`/balance/${props.params.id}`); } catch (e) { err.value = e.message; } };
    onMounted(load);
    const saveAdj = async () => { try { await post('/admin/adjustments', { employeeId: props.params.id, ...adj.value }); toast('Düzəliş edildi', 'success'); adj.value = null; load(); } catch (e) { toast(e.message, 'error'); } };
    const openEdit = async () => { const all = await get('/admin/employees'); edit.value = all.find((x) => x.id === props.params.id); };
    return { d, err, adj, saveAdj, edit, openEdit, load, fd, num, isHr, posName, ouName, empName, COMP, id: props.params.id, seesAll };
  },
  template: `<div>
  <div v-if="err" class="alert error">{{ err }}</div>
  <template v-if="d">
  <div class="page-head"><div><h1>{{ d.employee.lastName }} {{ d.employee.firstName }} {{ d.employee.patronymic }}</h1><div class="muted">{{ posName(d.employee.positionId) }} · {{ ouName(d.employee.orgUnitId) }} · Rəhbər: {{ empName(d.employee.lineManagerId) }} · İşə qəbul: {{ fd(d.employee.hireDate) }} · Tabel {{ d.employee.tabelNo }}</div></div>
    <div class="row"><a class="btn" :href="'#/explain?emp='+id">🧮 Balans izahı</a><a v-if="isHr()" class="btn" :href="'#/request/new?emp='+id">➕ Adından ərizə</a><button v-if="isHr()" class="btn" @click="adj={workYearStart:(d.workYears.find(w=>w.status==='current')||d.workYears[0]).start, days:1, reason:'', docRef:''}">± Balans düzəlişi</button><button v-if="isHr()" class="btn" @click="openEdit">Redaktə</button></div></div>
  <div class="grid g4"><div class="stat hero"><div class="l">Bu günə olan</div><div class="v">{{ num(d.totals.dueToday) }}</div></div><div class="stat"><div class="l">Cari</div><div class="v">{{ d.totals.current }}</div></div><div class="stat"><div class="l">İl sonu</div><div class="v">{{ d.totals.yearEnd }}</div></div><div class="stat"><div class="l">Plan {{ d.coverage.year }}</div><div class="v">{{ d.coverage.pct }}%</div><Progress :pct="d.coverage.pct" :limit="d.coverage.limit" /></div></div>
  <div class="card" style="margin-top:16px"><h2>İş illəri</h2><table><thead><tr><th>İş ili</th><th>Komponentlər</th><th class="right">Hüquq</th><th class="right">İstifadə</th><th class="right">Rezerv</th><th class="right">Gözləyən</th><th class="right">Qalıq</th></tr></thead>
    <tbody><tr v-for="w in d.workYears" :key="w.start"><td class="nowrap">{{ fd(w.start) }} – {{ fd(w.end) }}</td><td class="small">{{ w.components.map(c=>COMP[c.type]+' '+c.days).join(' + ') }}</td><td class="right">{{ w.entitlement }}</td><td class="right">{{ w.used }}</td><td class="right">{{ w.reserved }}</td><td class="right">{{ w.pending }}</td><td class="right"><b>{{ w.remaining }}</b></td></tr></tbody></table></div>
  <div class="grid g2">
    <div class="card"><h2>Ərizələr</h2><table><tr v-for="r in d.requests" :key="r.id" class="click" @click="go('#/request/'+r.id)"><td class="nowrap">{{ fd(r.startDate) }} – {{ fd(r.endDate) }}</td><td>{{ r.leaveDays }}</td><td><StatusPill :s="r.status" /></td></tr></table></div>
    <div class="card"><h2>Əmrlər</h2><table><tr v-for="o in d.orders" :key="o.id" class="click" @click="go('#/order/'+o.id)"><td>{{ o.number }}</td><td class="nowrap">{{ fd(o.startDate) }}</td><td>{{ o.leaveDays }}</td><td class="small">{{ o.status }}</td></tr></table></div>
  </div>
  </template>
  <Modal v-if="adj" title="Balans düzəlişi (BR-14)" @close="adj=null">
    <label class="f">İş ili<select v-model="adj.workYearStart"><option v-for="w in d.workYears" :key="w.start" :value="w.start">{{ fd(w.start) }} – {{ fd(w.end) }}</option></select></label>
    <label class="f">Gün (+ / −)<input type="number" v-model.number="adj.days"></label>
    <label class="f">Səbəb (məcburi)<textarea v-model="adj.reason"></textarea></label>
    <label class="f">Sənəd istinadı<input v-model="adj.docRef"></label>
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" :disabled="!adj.reason" @click="saveAdj">Saxla</button></div>
  </Modal>
  <EmployeeForm v-if="edit" :emp="edit" @close="edit=null" @saved="edit=null;load();reloadMe()" /></div>`,
};
