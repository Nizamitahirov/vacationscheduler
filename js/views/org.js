// Org / Team structure
import { post } from '../api.js';
import { state, posName, toast, has } from '../store.js';
const { ref, computed } = Vue;
const Node = {
  name: 'OrgNode', props: ['emp', 'all'],
  setup(props) { const kids = computed(() => props.all.filter((e) => e.lineManagerId === props.emp.id).sort((a, b) => a.lastName.localeCompare(b.lastName))); const open = ref(true); return { kids, open, posName }; },
  template: `<li><span class="row" style="gap:6px"><button v-if="kids.length" class="btn link sm" @click="open=!open">{{ open?'▾':'▸' }}</button><span v-else style="width:22px"></span><a :href="'#/employee/'+emp.id"><b>{{ emp.lastName }} {{ emp.firstName }}</b></a><span class="small muted">{{ posName(emp.positionId) }}</span><span v-if="kids.length" class="pill gray">{{ kids.length }}</span></span>
    <ul v-if="open && kids.length"><OrgNode v-for="k in kids" :key="k.id" :emp="k" :all="all" /></ul></li>`,
};
Node.components = { OrgNode: Node };
const Unit = {
  name: 'OrgUnit', props: ['unit', 'units'],
  setup(props) { const kids = computed(() => props.units.filter((u) => u.parentId === props.unit.id)); const people = computed(() => state.me.directory.filter((e) => e.orgUnitId === props.unit.id)); return { kids, people }; },
  template: `<li><b>🏢 {{ unit.nameAz }}</b> <span class="small muted">{{ people.length }} nəfər</span><ul><li v-for="p in people" :key="p.id" class="small"><a :href="'#/employee/'+p.id">{{ p.lastName }} {{ p.firstName }}</a></li><OrgUnit v-for="k in kids" :key="k.id" :unit="k" :units="units" /></ul></li>`,
};
Unit.components = { OrgUnit: Unit };
export default {
  props: ['params', 'query'], components: { OrgNode: Node, OrgUnit: Unit },
  setup() {
    const tab = ref('people'); const all = computed(() => state.me.directory);
    const roots = computed(() => all.value.filter((e) => !e.lineManagerId || !all.value.find((x) => x.id === e.lineManagerId)));
    const units = computed(() => state.me.orgUnits); const unitRoots = computed(() => units.value.filter((u) => !u.parentId));
    const nu = ref({ nameAz: '', parentId: '' });
    const addUnit = async () => { try { await post('/admin/orgunits', nu.value); toast('Əlavə edildi', 'success'); nu.value = { nameAz: '', parentId: '' }; window.__reloadMe(); } catch (e) { toast(e.message, 'error'); } };
    const np = ref({ titleAz: '', baseLeaveDays: 21, extraLeaveDays: 0 });
    const addPos = async () => { try { await post('/admin/positions', np.value); toast('Əlavə edildi', 'success'); window.__reloadMe(); } catch (e) { toast(e.message, 'error'); } };
    return { tab, all, roots, units, unitRoots, nu, addUnit, np, addPos, has, state };
  },
  template: `<div>
  <div class="page-head"><div><h1>Org / Team structure</h1><div class="muted">Line manager iyerarxiyası və struktur bölmələr</div></div></div>
  <div class="card"><div class="tabs"><button :class="{active:tab==='people'}" @click="tab='people'">Tabelik (Line Manager)</button><button :class="{active:tab==='units'}" @click="tab='units'">Struktur bölmələr</button><button v-if="has('hr_admin')" :class="{active:tab==='admin'}" @click="tab='admin'">İdarə et</button></div>
    <div v-if="tab==='people'" class="tree"><ul><OrgNode v-for="r in roots" :key="r.id" :emp="r" :all="all" /></ul></div>
    <div v-if="tab==='units'" class="tree"><ul><OrgUnit v-for="u in unitRoots" :key="u.id" :unit="u" :units="units" /></ul></div>
    <div v-if="tab==='admin'" class="grid g2">
      <div><h3>Yeni bölmə</h3><div class="row"><input v-model="nu.nameAz" placeholder="Ad"><select v-model="nu.parentId"><option value="">— yuxarı bölmə —</option><option v-for="u in units" :key="u.id" :value="u.id">{{ u.nameAz }}</option></select><button class="btn primary" @click="addUnit">Əlavə et</button></div></div>
      <div><h3>Yeni vəzifə</h3><div class="row"><input v-model="np.titleAz" placeholder="Vəzifə"><label class="f">Əsas gün<input type="number" v-model.number="np.baseLeaveDays" style="width:80px"></label><label class="f">Əlavə<input type="number" v-model.number="np.extraLeaveDays" style="width:70px"></label><button class="btn primary" @click="addPos">Əlavə et</button></div>
        <table style="margin-top:10px"><tr v-for="(p,id) in state.me.positions" :key="id"><td>{{ p.titleAz }}</td><td>{{ p.baseLeaveDays }} + {{ p.extraLeaveDays||0 }} gün</td></tr></table></div>
    </div>
  </div></div>`,
};
