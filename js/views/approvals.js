// Təsdiq növbəsi (HR yoxlaması → Line Manager son təsdiq)
import { get, post } from '../api.js';
import { state, fd, toast, empName, isHr } from '../store.js';
import { StatusPill, RuleList, Modal } from '../components.js';
const { ref, onMounted, computed } = Vue;
export default {
  props: ['params', 'query'], components: { StatusPill, RuleList, Modal },
  setup() {
    const list = ref([]); const busy = ref(false); const dlg = ref(null); const comment = ref(''); const sel = ref([]);
    const load = async () => { list.value = await get('/requests?scope=approvals'); sel.value = []; };
    onMounted(load);
    const act = async (r, action) => {
      if (['return', 'reject'].includes(action) && !dlg.value) { dlg.value = { r, action }; comment.value = ''; return; }
      busy.value = true;
      try { await post(`/requests/${r.id}/action`, { action, comment: comment.value }); toast('Yeniləndi', 'success'); dlg.value = null; await load(); window.__reloadMe && window.__reloadMe(); } catch (e) { toast(e.message, 'error'); }
      busy.value = false;
    };
    const bulk = async () => { busy.value = true; let ok = 0; for (const id of sel.value) { try { await post(`/requests/${id}/action`, { action: 'approve' }); ok++; } catch (e) { toast(`${empName(list.value.find((x) => x.id === id)?.employeeId)}: ${e.message}`, 'error'); } } toast(`${ok} ərizə təsdiqləndi`, 'success'); busy.value = false; load(); };
    const hrList = computed(() => list.value.filter((x) => x.status === 'hr_review'));
    const lmList = computed(() => list.value.filter((x) => x.status === 'manager_approval'));
    return { list, hrList, lmList, act, busy, dlg, comment, fd, empName, isHr, sel, bulk };
  },
  template: `<div>
  <div class="page-head"><div><h1>Təsdiqlər</h1><div class="muted">Zəncir: Əməkdaş → HR yoxlaması → Line Manager (son təsdiq)</div></div><button v-if="sel.length" class="btn primary" :disabled="busy" @click="bulk">Seçilənləri təsdiq et ({{ sel.length }})</button></div>
  <div v-for="grp in [{t:'HR yoxlaması', l:hrList}, {t:'Line Manager — son təsdiq', l:lmList}]" :key="grp.t" class="card">
    <h2>{{ grp.t }} <span class="pill gray">{{ grp.l.length }}</span></h2>
    <div v-if="!grp.l.length" class="muted">Gözləyən ərizə yoxdur</div>
    <div v-for="r in grp.l" :key="r.id" class="card" style="background:var(--surface-2);box-shadow:none">
      <div class="row" style="justify-content:space-between">
        <div class="row"><input type="checkbox" :value="r.id" v-model="sel"><div><b>{{ empName(r.employeeId) }}</b> · {{ fd(r.startDate) }} – {{ fd(r.endDate) }} · <b>{{ r.leaveDays }}</b> gün · işə çıxma {{ fd(r.returnDate) }} <StatusPill :s="r.status" />
          <div class="small muted">Ödəniş: {{ r.payoutOption==='with_salary'?'ay sonu maaşla':'məzuniyyətdən əvvəl' }}<span v-if="r.comment"> · “{{ r.comment }}”</span></div></div></div>
        <div class="row"><a class="btn sm" :href="'#/request/'+r.id">Ətraflı</a><button class="btn sm ok" :disabled="busy" @click="act(r,'approve')">Təsdiq et</button><button class="btn sm" :disabled="busy" @click="act(r,'return')">Qaytar</button><button class="btn sm danger" :disabled="busy" @click="act(r,'reject')">Rədd et</button></div>
      </div>
      <RuleList :results="(r.ruleResults||[]).filter(x=>x.level!=='info' || x.code==='BR-08')" />
    </div>
  </div>
  <Modal v-if="dlg" :title="dlg.action==='return'?'Düzəlişə qaytar':'Rədd et'" @close="dlg=null">
    <label class="f">Şərh (məcburi)<textarea v-model="comment" rows="3"></textarea></label>
    <div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn" @click="dlg=null">Bağla</button><button class="btn primary" :disabled="!comment||busy" @click="act(dlg.r, dlg.action)">Təsdiqlə</button></div>
  </Modal></div>`,
};
