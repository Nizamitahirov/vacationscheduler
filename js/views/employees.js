// Əməkdaşlar (HR): siyahı, əlavə/redaktə, giriş hesabı və rollar
import { get, post } from '../api.js';
import { state, fd, toast, isHr, has, posName, ouName, empName, ROLE_LABELS } from '../store.js';
import { Modal, exportXlsx } from '../components.js';
const { ref, computed, onMounted } = Vue;
export const EmployeeForm = {
  props: ['emp'], emits: ['saved', 'close'], components: { Modal },
  setup(props, { emit }) {
    const e = ref(JSON.parse(JSON.stringify(props.emp || { firstName: '', lastName: '', patronymic: '', email: '', tabelNo: '', positionId: '', orgUnitId: '', lineManagerId: '', hireDate: '', priorExperienceDays: 0, monthlyGross: 0, extraLeaveGrants: [], status: 'active' })));
    const roles = ref((props.emp?.roles || ['employee']).filter((r) => r !== 'line_manager'));
    const password = ref(''); const busy = ref(false);
    const priorYears = computed({ get: () => Math.round((e.value.priorExperienceDays || 0) / 365.25 * 10) / 10, set: (v) => { e.value.priorExperienceDays = Math.round(Number(v) * 365.25); } });
    const save = async () => { busy.value = true; try { const body = { employee: e.value, roles: roles.value }; if (password.value) body.password = password.value; await post('/admin/employees', body); toast('Saxlanıldı', 'success'); emit('saved'); } catch (er) { toast(er.message, 'error'); } busy.value = false; };
    const addGrant = () => e.value.extraLeaveGrants.push({ type: 'social', days: 2, from: e.value.hireDate || '', to: '', note: '' });
    return { e, roles, password, busy, save, addGrant, priorYears, state, ROLE_LABELS, has };
  },
  template: `<Modal :title="emp ? 'Əməkdaşı redaktə et' : 'Yeni əməkdaş'" @close="$emit('close')">
    <div class="grid g2" style="gap:10px">
      <label class="f">Ad<input v-model="e.firstName"></label><label class="f">Soyad<input v-model="e.lastName"></label>
      <label class="f">Ata adı<input v-model="e.patronymic"></label><label class="f">Tabel №<input v-model="e.tabelNo"></label>
      <label class="f">E-poçt (giriş)<input v-model="e.email" type="email"></label><label class="f">İşə qəbul tarixi<input type="date" v-model="e.hireDate"></label>
      <label class="f">Vəzifə<select v-model="e.positionId"><option v-for="(p,id) in state.me.positions" :key="id" :value="id">{{ p.titleAz }}</option></select></label>
      <label class="f">Bölmə<select v-model="e.orgUnitId"><option v-for="o in state.me.orgUnits" :key="o.id" :value="o.id">{{ o.nameAz }}</option></select></label>
      <label class="f">Line Manager<select v-model="e.lineManagerId"><option value="">—</option><option v-for="x in state.me.directory" :key="x.id" :value="x.id">{{ x.lastName }} {{ x.firstName }}</option></select></label>
      <label class="f">Əvvəlki əmək stajı (il)<input type="number" step="0.1" v-model="priorYears"></label>
      <label class="f">Aylıq gross maaş (AZN)<input type="number" v-model.number="e.monthlyGross"></label>
      <label class="f">Status<select v-model="e.status"><option value="active">Aktiv</option><option value="terminated">İşdən çıxıb</option></select></label>
      <label class="f">Əvəzedici (delegat)<select v-model="e.delegateId"><option :value="null">—</option><option v-for="x in state.me.directory" :key="x.id" :value="x.id">{{ x.lastName }} {{ x.firstName }}</option></select></label>
      <div class="row"><label class="f">Delegasiya başlanğıc<input type="date" v-model="e.delegateFrom"></label><label class="f">son<input type="date" v-model="e.delegateTo"></label></div>
    </div>
    <h3 style="margin-top:14px">Əlavə məzuniyyət hüquqları (sosial, kollektiv müqavilə…)</h3>
    <div v-for="(g,i) in e.extraLeaveGrants" :key="i" class="row" style="margin-bottom:6px"><select v-model="g.type"><option value="social">Sosial</option><option value="collective">Kollektiv müqavilə</option><option value="other">Digər</option></select><input type="number" v-model.number="g.days" style="width:70px"><input type="date" v-model="g.from"><input type="date" v-model="g.to"><input v-model="g.note" placeholder="Əsas (məs. 2 uşaq)"><button class="btn link" @click="e.extraLeaveGrants.splice(i,1)">✕</button></div>
    <button class="btn sm" @click="addGrant">+ Əlavə hüquq</button>
    <h3 style="margin-top:14px">Giriş və rollar</h3>
    <div class="row"><label v-for="r in ['hr','hr_admin','payroll','viewer']" :key="r" class="row small"><input type="checkbox" :value="r" v-model="roles" :disabled="r==='hr_admin' && !has('hr_admin')"> {{ ROLE_LABELS[r] }}</label></div>
    <div class="small muted">Line Manager rolu tabeliyində işçi olduqda avtomatik verilir.</div>
    <label class="f" style="margin-top:8px">{{ emp?.hasLogin ? 'Yeni parol (dəyişmək üçün)' : 'İlkin parol (giriş hesabı yaradılır, ən azı 8 simvol)' }}<input v-model="password" type="text" autocomplete="new-password"></label>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" @click="$emit('close')">Bağla</button><button class="btn primary" :disabled="busy" @click="save">Saxla</button></div>
  </Modal>`,
};
export default {
  props: ['params', 'query'], components: { EmployeeForm },
  setup() {
    const list = ref([]); const q = ref(''); const edit = ref(null); const creating = ref(false);
    const load = async () => { list.value = await get('/admin/employees'); };
    onMounted(load);
    const rows = computed(() => list.value.filter((e) => !q.value || `${e.lastName} ${e.firstName} ${e.tabelNo} ${e.email}`.toLowerCase().includes(q.value.toLowerCase())).sort((a, b) => a.lastName.localeCompare(b.lastName)));
    const saved = async () => { edit.value = null; creating.value = false; await load(); window.__reloadMe(); };
    const xls = () => exportXlsx('emekdaslar', rows.value.map((e) => ({ 'Tabel': e.tabelNo, 'Soyad': e.lastName, 'Ad': e.firstName, 'Vəzifə': posName(e.positionId), 'Bölmə': ouName(e.orgUnitId), 'Rəhbər': empName(e.lineManagerId), 'İşə qəbul': e.hireDate, 'E-poçt': e.email, 'Rollar': (e.roles || []).join(', ') })));
    return { list, rows, q, edit, creating, saved, xls, fd, isHr, posName, ouName, empName, ROLE_LABELS };
  },
  template: `<div>
  <div class="page-head"><div><h1>Əməkdaşlar</h1></div><div class="row"><button class="btn" @click="xls">⬇ Excel</button><button v-if="isHr()" class="btn primary" @click="creating=true">➕ Yeni əməkdaş</button></div></div>
  <div class="card"><input v-model="q" placeholder="Axtar…" style="margin-bottom:10px">
    <div class="table-wrap"><table><thead><tr><th>Tabel</th><th>Ad Soyad</th><th>Vəzifə / bölmə</th><th>Rəhbər</th><th>İşə qəbul</th><th>Rollar</th><th></th></tr></thead>
    <tbody><tr v-for="e in rows" :key="e.id" :style="e.status==='terminated'?'opacity:.5':''"><td>{{ e.tabelNo }}</td><td><a :href="'#/employee/'+e.id"><b>{{ e.lastName }} {{ e.firstName }}</b></a><div class="small muted">{{ e.email }}</div></td><td class="small">{{ posName(e.positionId) }}<br>{{ ouName(e.orgUnitId) }}</td><td class="small">{{ empName(e.lineManagerId) }}</td><td class="nowrap">{{ fd(e.hireDate) }}</td>
      <td><span v-for="r in (e.roles||[]).filter(r=>r!=='employee')" :key="r" class="pill blue" style="margin:1px">{{ ROLE_LABELS[r] }}</span><span v-if="!e.hasLogin" class="pill gray">giriş yoxdur</span></td><td><button v-if="isHr()" class="btn sm" @click="edit=e">Redaktə</button></td></tr></tbody></table></div>
  </div>
  <EmployeeForm v-if="edit||creating" :emp="edit" @close="edit=null;creating=false" @saved="saved" /></div>`,
};
