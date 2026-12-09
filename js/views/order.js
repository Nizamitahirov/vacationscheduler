// Əmr: çap görünüşü, imza paneli, ödəniş
import { get, post } from '../api.js';
import { state, fd, fdt, money, toast, isHr, ORDER_STATUS, COMP } from '../store.js';
import { SignaturePad, Modal } from '../components.js';
const { ref, onMounted, computed } = Vue;
export default {
  props: ['params', 'query'], components: { SignaturePad, Modal },
  setup(props) {
    const d = ref(null); const err = ref(''); const sig = ref(null); const signing = ref(null); const busy = ref(false); const cancelDlg = ref(false); const reason = ref('');
    const load = async () => { try { d.value = await get(`/orders/${props.params.id}`); } catch (e) { err.value = e.message; } };
    onMounted(load);
    const sign = async () => { busy.value = true; try { await post(`/orders/${props.params.id}/sign`, { role: signing.value, image: sig.value }); toast('İmzalandı', 'success'); signing.value = null; sig.value = null; load(); } catch (e) { toast(e.message, 'error'); } busy.value = false; };
    const paid = async () => { try { await post(`/orders/${props.params.id}/paid`, {}); toast('Ödəniş qeyd edildi', 'success'); load(); } catch (e) { toast(e.message, 'error'); } };
    const cancel = async () => { try { await post(`/orders/${props.params.id}/cancel`, { reason: reason.value }); toast('Ləğv əmri yaradıldı', 'success'); cancelDlg.value = false; load(); } catch (e) { toast(e.message, 'error'); } };
    const sigImg = (role) => { const s = d.value?.order.signatures?.[role]; return s ? d.value.signatures[s.signatureId] : null; };
    const o = computed(() => d.value?.order);
    const kind = (c) => (c === 'base' ? 'əsas məzuniyyət' : `əlavə məzuniyyət (${COMP[c].toLowerCase()})`);
    return { d, o, err, sig, signing, sign, paid, busy, sigImg, fd, fdt, money, isHr, ORDER_STATUS, COMP, kind, cancelDlg, reason, cancel, print: () => window.print() };
  },
  template: `<div>
  <div v-if="err" class="alert error">{{ err }}</div>
  <template v-if="o">
  <div class="page-head no-print"><div><h1>Əmr № {{ o.number }}</h1><span class="pill" :class="(ORDER_STATUS[o.status]||[])[1]">{{ (ORDER_STATUS[o.status]||[o.status])[0] }}</span> <span class="muted small">mənbə: {{ o.source }}</span></div>
    <div class="row">
      <button v-if="o.status==='pending_signature' && d.canSignHr && !o.signatures?.hr" class="btn primary" @click="signing='hr'">✍ HR / səlahiyyətli şəxs kimi imzala</button>
      <button v-if="o.status==='pending_signature' && d.canSignEmployee && !o.signatures?.employee" class="btn primary" @click="signing='employee'">✍ Tanış oldum — imzala</button>
      <button v-if="o.type==='grant' && o.status==='signed' && d.canPay" class="btn ok" @click="paid">💳 Ödənildi</button>
      <button v-if="o.type==='grant' && !['cancelled'].includes(o.status) && isHr() && !o.executed" class="btn danger" @click="cancelDlg=true">Ləğv əmri</button>
      <a v-if="o.requestId" class="btn" :href="'#/request/'+o.requestId">Ərizə</a>
      <button class="btn" @click="print">🖨 Çap / PDF</button>
    </div></div>
  <div class="order-doc">
    <div style="text-align:center;font-weight:700">{{ d.settings.companyName }}</div>
    <h2>ƏMR № {{ o.number }}</h2>
    <div style="display:flex;justify-content:space-between"><span>Bakı şəhəri</span><span>{{ fd(o.date) }}</span></div>
    <template v-if="o.type==='grant'">
      <p style="text-align:center;font-weight:700">Əmək məzuniyyəti verilməsi haqqında</p>
      <p>Azərbaycan Respublikası Əmək Məcəlləsinə və əməkdaşın ərizəsinə əsasən, <b>ƏMR EDİRƏM:</b></p>
      <p>1. {{ o.employeeSnapshot?.orgUnit }} — {{ o.employeeSnapshot?.position }} <b>{{ o.employeeSnapshot?.fullName }} {{ o.employeeSnapshot?.patronymic }}</b> (tabel № {{ o.employeeSnapshot?.tabelNo }}) <b>{{ fd(o.startDate) }}</b> tarixindən <b>{{ fd(o.endDate) }}</b> tarixinədək <b>{{ o.leaveDays }}</b> təqvim günü müddətinə əmək məzuniyyəti verilsin. İşə çıxma tarixi: <b>{{ fd(o.returnDate) }}</b>.</p>
      <p>2. Məzuniyyət günləri aşağıdakı iş illəri üzrə silinsin:</p>
      <table><thead><tr><th>İş ili</th><th>Məzuniyyətin növü</th><th>Gün</th></tr></thead><tbody><tr v-for="(x,i) in o.deductions||[]" :key="i"><td>{{ fd(x.wyStart) }} – {{ fd(x.wyEnd) }}</td><td>{{ kind(x.component) }}</td><td>{{ x.days }}</td></tr></tbody></table>
      <p>3. Məzuniyyət haqqı {{ o.payoutOption==='with_salary' ? 'əməkdaşın yazılı razılığı ilə ay sonu əmək haqqı ilə birlikdə' : 'məzuniyyət başlanmazdan əvvəl' }} ödənilsin.<span v-if="d.settings.showPayOnOrder && o.estimatedGross"> Təxmini məbləğ: {{ money(o.estimatedGross) }} (gross).</span></p>
      <p>Əsas: əməkdaşın {{ d.request ? fd(d.request.createdAt) + ' tarixli ' : '' }}ərizəsi.</p>
    </template>
    <template v-else>
      <p style="text-align:center;font-weight:700">Əmrin ləğv edilməsi haqqında</p>
      <p><b>{{ o.employeeSnapshot?.fullName }}</b> barəsində № {{ o.cancelsNumber }} əmri ({{ fd(o.startDate) }} – {{ fd(o.endDate) }}, {{ o.leaveDays }} gün) ləğv edilsin, silinmiş günlər balansa bərpa olunsun. Səbəb: {{ o.reason }}</p>
    </template>
    <div class="sig"><div>{{ d.settings.orderSignerTitle }} / HR</div><div><img v-if="sigImg('hr')" :src="sigImg('hr').image"><div class="small">{{ sigImg('hr') ? sigImg('hr').name + ', ' + fdt(sigImg('hr').at) : '______________' }}</div></div></div>
    <div class="sig"><div>Əmrlə tanış oldum:</div><div><img v-if="sigImg('employee')" :src="sigImg('employee').image"><div class="small">{{ sigImg('employee') ? sigImg('employee').name + ', ' + fdt(sigImg('employee').at) : '______________' }}</div></div></div>
    <div v-if="d.consent" class="sig"><div class="small">Ay sonu maaşla ödənişə razılıq:</div><div><img :src="d.consent.image"><div class="small">{{ d.consent.name }}, {{ fdt(d.consent.at) }}</div></div></div>
    <div v-if="o.status==='paid'" class="small" style="margin-top:12px">Ödənilib: {{ fdt(o.paidAt) }}</div>
  </div>
  </template>
  <Modal v-if="signing" title="İmza" @close="signing=null"><p class="small muted">İmza sənədin məzmununun SHA-256 hash-i ilə birlikdə saxlanılır. İmzadan sonra əmr kilidlənir.</p><SignaturePad v-model="sig" /><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" @click="signing=null">Bağla</button><button class="btn primary" :disabled="!sig||busy" @click="sign">İmzala</button></div></Modal>
  <Modal v-if="cancelDlg" title="Ləğv əmri" @close="cancelDlg=false"><label class="f">Səbəb (məcburi)<textarea v-model="reason" rows="3"></textarea></label><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn danger" :disabled="!reason" @click="cancel">Ləğv əmri yarat</button></div></Modal>
  </div>`,
};
