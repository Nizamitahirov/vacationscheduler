// Ərizə: yeni / redaktə / baxış + təsdiq əməliyyatları
import { get, post } from '../api.js';
import { state, fd, fdt, money, toast, isHr, empName, COMP } from '../store.js';
import { StatusPill, RuleList, SignaturePad, Modal } from '../components.js';
const { ref, reactive, computed, onMounted, watch } = Vue;

const ACTION_LABELS = { submit: 'Göndər', approve: 'Təsdiq et', return: 'Düzəlişə qaytar', reject: 'Rədd et', confirm: 'Təsdiq edirəm, çıxıram', cancel: 'Ləğv et', reschedule: 'Tarixi dəyiş', order: 'Əmri indi yarat' };

export default {
  props: ['params', 'query'], components: { StatusPill, RuleList, SignaturePad, Modal },
  setup(props) {
    const id = props.params.id; const isNew = !id;
    const req = ref(null); const actions = ref([]); const err = ref(''); const busy = ref(false);
    const form = reactive({ employeeId: props.query?.emp || state.me.employeeId, startDate: props.query?.start || '', leaveDays: Number(props.query?.days || 14), payoutOption: 'before_leave', comment: '', urgent: false, override: false, consent: null, consentAgree: false });
    const pv = ref(null); let timer = null;
    const editable = computed(() => isNew || (req.value && ['draft', 'returned'].includes(req.value.status) && (req.value.employeeId === state.me.employeeId || isHr())));
    const load = async () => {
      if (isNew) return;
      try {
        const r = await get(`/requests/${id}`); req.value = r.request; actions.value = r.actions;
        Object.assign(form, { employeeId: r.request.employeeId, startDate: r.request.startDate, leaveDays: r.request.leaveDays, payoutOption: r.request.payoutOption, comment: r.request.comment || '', urgent: r.request.urgent, override: r.request.override });
        preview();
      } catch (e) { err.value = e.message; }
    };
    const preview = () => {
      clearTimeout(timer);
      if (!form.startDate || !form.leaveDays) { pv.value = null; return; }
      timer = setTimeout(async () => { try { pv.value = await post('/preview', { id: id || undefined, employeeId: form.employeeId, startDate: form.startDate, leaveDays: form.leaveDays, urgent: form.urgent, override: form.override, payoutOption: form.payoutOption, supersedesId: req.value?.supersedesId }); } catch (e) { pv.value = { results: [{ code: 'ERR', level: 'error', message: e.message }] }; } }, 250);
    };
    watch(() => [form.startDate, form.leaveDays, form.employeeId, form.urgent, form.override, form.payoutOption], () => editable.value && preview());
    onMounted(() => { load(); if (isNew) preview(); });
    const save = async (submit) => {
      if (form.payoutOption === 'with_salary' && !req.value?.consentSignatureId && (!form.consent || !form.consentAgree)) { toast('“Ay sonu maaşla” üçün razılıq qeydi və imza tələb olunur', 'error'); return; }
      busy.value = true;
      try {
        const r = await post('/requests', { id: id || undefined, employeeId: form.employeeId, startDate: form.startDate, leaveDays: form.leaveDays, payoutOption: form.payoutOption, comment: form.comment, urgent: form.urgent, override: form.override, consentSignature: form.payoutOption === 'with_salary' ? form.consent : undefined, submit });
        toast(submit ? 'Ərizə göndərildi' : 'Qaralama saxlanıldı', 'success');
        if (isNew) location.hash = '#/request/' + r.request.id; else load();
      } catch (e) { toast(e.message, 'error'); }
      busy.value = false;
    };
    const dlg = ref(null); const comment = ref('');
    const act = async (a) => {
      if (['return', 'reject', 'cancel'].includes(a) && !dlg.value) { dlg.value = a; comment.value = ''; return; }
      busy.value = true;
      try {
        const r = await post(`/requests/${id}/action`, { action: a, comment: comment.value });
        dlg.value = null;
        if (a === 'reschedule') { toast('Yeni qaralama yaradıldı — tarixləri dəyişib göndərin'); location.hash = '#/request/' + r.request.id; }
        else if (a === 'order') { toast('Əmr yaradıldı: ' + r.order.number, 'success'); location.hash = '#/order/' + r.order.id; }
        else { toast('Status yeniləndi', 'success'); load(); }
      } catch (e) { toast(e.message, 'error'); }
      busy.value = false;
    };
    const employees = computed(() => state.me.directory.slice().sort((a, b) => a.lastName.localeCompare(b.lastName)));
    return { id, isNew, req, actions, err, busy, form, pv, editable, save, act, dlg, comment, ACTION_LABELS, fd, fdt, money, isHr, empName, employees, state, COMP };
  },
  template: `<div>
  <div class="page-head"><div><h1>{{ isNew ? 'Yeni məzuniyyət ərizəsi' : 'Məzuniyyət ərizəsi' }}</h1>
    <div class="muted" v-if="req">{{ empName(req.employeeId) }} · <StatusPill :s="req.status" /> <span v-if="req.orderNumber"> · Əmr: <a :href="'#/order/'+req.orderId">{{ req.orderNumber }}</a></span><span v-if="req.supersedesId"> · <a :href="'#/request/'+req.supersedesId">əvvəlki ərizəni əvəz edir</a></span></div></div>
    <div class="row" v-if="!isNew"><button v-for="a in actions" :key="a" class="btn" :class="{primary: ['approve','submit','confirm'].includes(a), danger: ['reject','cancel'].includes(a)}" :disabled="busy" @click="act(a)">{{ ACTION_LABELS[a] }}</button></div>
  </div>
  <div v-if="err" class="alert error">{{ err }}</div>
  <div v-if="req && req.status==='returned'" class="alert warning">Ərizə düzəliş üçün qaytarılıb: {{ (req.history||[]).filter(h=>h.action==='return').slice(-1)[0]?.comment }}</div>
  <div class="grid g2">
    <div class="card">
      <h2>Məlumatlar</h2>
      <div class="grid" style="gap:10px">
        <label class="f" v-if="isHr() && editable">Əməkdaş<select v-model="form.employeeId"><option v-for="e in employees" :key="e.id" :value="e.id">{{ e.lastName }} {{ e.firstName }}</option></select></label>
        <div class="grid g2" style="gap:10px">
          <label class="f">Başlama tarixi<input type="date" v-model="form.startDate" :disabled="!editable"></label>
          <label class="f">Məzuniyyət günləri<input type="number" min="1" max="120" v-model.number="form.leaveDays" :disabled="!editable"></label>
        </div>
        <label class="f">Məzuniyyət haqqının ödənilməsi
          <select v-model="form.payoutOption" :disabled="!editable"><option value="before_leave">Məzuniyyətə çıxdığı gündən əvvəl (qanuni default)</option><option value="with_salary">Ay sonu maaşla birlikdə</option></select></label>
        <div v-if="form.payoutOption==='with_salary' && editable && !req?.consentSignatureId" class="card" style="background:var(--surface-2)">
          <label class="row small"><input type="checkbox" v-model="form.consentAgree"> Məzuniyyət haqqının ay sonu əmək haqqı ilə birlikdə ödənilməsinə razıyam.</label>
          <SignaturePad v-model="form.consent" />
        </div>
        <div v-if="req?.consentSignatureId" class="alert success">Razılıq imzalanıb (ay sonu maaşla ödəniş)</div>
        <label class="f">Şərh<textarea v-model="form.comment" rows="2" :disabled="!editable"></textarea></label>
        <div v-if="isHr() && editable" class="row small"><label class="row"><input type="checkbox" v-model="form.urgent"> Təcili (BR-11 istisnası)</label><label class="row"><input type="checkbox" v-model="form.override"> İlk 6 ay istisnası (BR-10)</label></div>
        <div v-if="editable" class="row"><button class="btn" :disabled="busy" @click="save(false)">Qaralama saxla</button><button class="btn primary" :disabled="busy || (pv && !pv.ok)" @click="save(true)">Göndər</button></div>
        <div v-if="editable && pv && !pv.ok" class="small muted">Göndərmək üçün qırmızı xətaları aradan qaldırın.</div>
      </div>
    </div>
    <div class="card">
      <h2>Canlı önizləmə</h2>
      <div v-if="!pv" class="muted">Tarix və gün sayını seçin</div>
      <template v-else>
        <div v-if="pv.endDate" class="kv" style="margin-bottom:10px">
          <div>Məzuniyyət</div><div><b>{{ fd(form.startDate) }} – {{ fd(pv.endDate) }}</b></div>
          <div>Məzuniyyət günləri</div><div>{{ pv.leaveDays }} gün <span class="muted small">(təqvim aralığı: {{ pv.calendarDays }} gün)</span></div>
          <div>İşə çıxma tarixi</div><div><b>{{ fd(pv.returnDate) }}</b></div>
          <div v-if="pv.excluded?.length">Sayılmayan bayramlar</div><div v-if="pv.excluded?.length" class="small">{{ pv.excluded.map(x=>fd(x.date)+' ('+x.nameAz+')').join(', ') }}</div>
          <div>Balansdan silinəcək</div><div class="small"><div v-for="(a,i) in pv.allocations" :key="i">{{ fd(a.wyStart) }} – {{ fd(a.wyEnd) }} iş ili: <b>{{ a.days }}</b> gün ({{ a.component==='base'?'əsas':'əlavə — '+COMP[a.component] }})</div></div>
          <div>Qalıq (il sonu)</div><div>{{ pv.balance?.yearEnd }} gün</div>
          <template v-if="pv.pay"><div>Təxmini məzuniyyət haqqı</div><div><b>{{ money(pv.pay.gross) }}</b> gross · ≈ {{ money(pv.pay.netEstimate) }} net<div class="small muted">Orta aylıq {{ money(pv.pay.avgMonthly) }} ({{ pv.pay.months }} ay) / 30.4 × {{ pv.pay.leaveDays }} gün. Təxmini — yekun məbləği mühasibat hesablayır.</div></div></template>
        </div>
        <RuleList :results="pv.results" />
        <div v-if="pv.results && !pv.results.length" class="alert success">Bütün qaydalar ödənilir ✓</div>
      </template>
    </div>
  </div>
  <div v-if="req" class="card"><h2>Təsdiq tarixçəsi</h2>
    <table><thead><tr><th>Vaxt</th><th>Kim</th><th>Əməliyyat</th><th>Şərh</th></tr></thead>
    <tbody><tr v-for="(h,i) in req.history||[]" :key="i"><td class="nowrap">{{ fdt(h.at) }}</td><td>{{ h.byName || h.by }}</td><td>{{ h.action }}<span v-if="h.to" class="muted"> → {{ h.to }}</span></td><td>{{ h.comment }}</td></tr></tbody></table>
  </div>
  <Modal v-if="dlg" :title="ACTION_LABELS[dlg]" @close="dlg=null">
    <label class="f">Şərh / səbəb (məcburi)<textarea v-model="comment" rows="3"></textarea></label>
    <div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn" @click="dlg=null">Bağla</button><button class="btn primary" :disabled="!comment || busy" @click="act(dlg)">{{ ACTION_LABELS[dlg] }}</button></div>
  </Modal>
  </div>`,
};
