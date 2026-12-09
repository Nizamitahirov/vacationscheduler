// Kalkulyatorlar: təxmini məzuniyyət haqqı + Gross↔Net 2026
import { post } from '../api.js';
import { state, fd, money, toast } from '../store.js';
const { ref, reactive, onMounted } = Vue;
export default {
  props: ['params', 'query'],
  setup() {
    const p = reactive({ startDate: '', leaveDays: 14 }); const pay = ref(null);
    const tx = reactive({ mode: 'gross', amount: 1500, year: 2026 }); const tax = ref(null);
    const calcPay = async () => { try { pay.value = await post('/calc/pay', p); } catch (e) { toast(e.message, 'error'); } };
    const calcTax = async () => { try { tax.value = await post('/calc/tax', tx.mode === 'gross' ? { gross: tx.amount, year: tx.year } : { net: tx.amount, year: tx.year }); } catch (e) { toast(e.message, 'error'); } };
    onMounted(() => { const n = state.cal.nextWorkingDay(state.me.today); p.startDate = n; calcTax(); });
    return { p, pay, tx, tax, calcPay, calcTax, fd, money, state };
  },
  template: `<div>
  <div class="page-head"><div><h1>Kalkulyatorlar</h1><div class="muted">Hesablamalar təxminidir — yekun məbləği mühasibat hesablayır</div></div></div>
  <div class="grid g2">
    <div class="card"><h2>Təxmini məzuniyyət haqqı</h2>
      <div class="grid g2" style="gap:10px"><label class="f">Başlama tarixi<input type="date" v-model="p.startDate"></label><label class="f">Gün<input type="number" v-model.number="p.leaveDays" min="1"></label></div>
      <button class="btn primary" style="margin-top:10px" @click="calcPay">Hesabla</button>
      <div v-if="pay" style="margin-top:12px">
        <div class="kv"><div>Orta aylıq qazanc</div><div><b>{{ money(pay.avgMonthly) }}</b> <span class="small muted">({{ pay.months }} ay{{ pay.fallback ? ', maaş tarixçəsi yoxdur — cari maaş' : ', '+pay.from+' – '+pay.to }})</span></div>
          <div>Orta günlük</div><div>{{ money(pay.avgDaily) }} <span class="small muted">= aylıq / 30.4</span></div>
          <div>Bitmə tarixi</div><div>{{ fd(pay.endDate) }}</div>
          <div>Məzuniyyət haqqı (gross)</div><div><b style="font-size:18px">{{ money(pay.gross) }}</b></div>
          <div>Təxmini net</div><div><b>{{ money(pay.netEstimate) }}</b> <span class="small muted">(həmin ayın maaşı ilə birlikdə vergiyə cəlb edildikdə artım)</span></div>
          <div>Maaş + məzuniyyət (net)</div><div>{{ money(pay.combined?.totalNet) }} <span class="small muted">gross {{ money(pay.combined?.totalGross) }}</span></div></div>
        <details style="margin-top:10px"><summary class="small">Son 12 ayın qazancı</summary><table><tr v-for="h in pay.history" :key="h.month"><td>{{ h.month }}</td><td class="right">{{ money(h.gross) }}</td></tr></table></details>
      </div>
    </div>
    <div class="card"><h2>Gross ↔ Net {{ tx.year }}</h2>
      <div class="row"><select v-model="tx.mode"><option value="gross">Gross → Net</option><option value="net">Net → Gross</option></select><input type="number" v-model.number="tx.amount" style="width:140px"><select v-model.number="tx.year"><option v-for="y in state.me.taxYears" :key="y" :value="Number(y)">{{ y }}</option></select><button class="btn primary" @click="calcTax">Hesabla</button></div>
      <div v-if="tax" style="margin-top:12px">
        <div class="grid g2"><div class="stat"><div class="l">Gross</div><div class="v">{{ money(tax.gross) }}</div></div><div class="stat hero"><div class="l">Net (əlinə)</div><div class="v">{{ money(tax.net) }}</div></div></div>
        <table style="margin-top:10px"><thead><tr><th>İşçidən tutulma</th><th class="right">Məbləğ</th></tr></thead><tbody>
          <tr v-for="i in tax.items" :key="i.key"><td>{{ i.label }}<div class="small muted">{{ i.note || (i.lines||[]).map(l=>(l.rate*100).toFixed(1).replace('.0','')+'% × '+l.base).join(' + ') }}</div></td><td class="right">{{ money(i.amount) }}</td></tr>
          <tr><td><b>Cəmi tutulma</b></td><td class="right"><b>{{ money(tax.deductions) }}</b></td></tr></tbody></table>
        <div v-if="tax.employer" class="small muted" style="margin-top:8px">İşəgötürən xərcləri: DSMF {{ money(tax.employer.dsmf) }}, işsizlik {{ money(tax.employer.unemployment) }}, tibbi {{ money(tax.employer.medical) }} → işəgötürənə ümumi xərc <b>{{ money(tax.employerCost) }}</b></div>
        <div v-if="!tax.verified" class="alert warning small">Gəlir vergisi dərəcələri 2026 Vergi Məcəlləsinə uyğundur; sosial sığorta dərəcələri HR/mühasibat tərəfindən yoxlanmalıdır (Ayarlar → Vergi qaydaları).</div>
      </div>
    </div>
  </div></div>`,
};
