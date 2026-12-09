// Balansım necə formalaşır?
import { get } from '../api.js';
import { state, fd, num, COMP } from '../store.js';
const { ref, onMounted } = Vue;
export default {
  props: ['params', 'query'],
  setup(props) {
    const empId = props.query?.emp || state.me.employeeId; const d = ref(null); const err = ref('');
    onMounted(async () => { try { d.value = await get(`/balance/${empId}`); setTimeout(() => { if (props.query?.wy) document.getElementById('wy-' + props.query.wy)?.scrollIntoView({ behavior: 'smooth' }); }, 100); } catch (e) { err.value = e.message; } });
    const bucket = { used: 'istifadə edilib', reserved: 'təsdiqlənib (rezerv)', pending: 'təsdiq gözləyir' };
    return { d, err, fd, num, COMP, bucket, state, query: props.query };
  },
  template: `<div>
  <div class="page-head"><div><h1>Balansım necə formalaşır?</h1><div class="muted">Hər rəqəmin mənbəyi, formulu və hüquqi əsası</div></div></div>
  <div v-if="err" class="alert error">{{ err }}</div>
  <template v-if="d">
  <div class="card"><h2>Əsas prinsiplər</h2>
    <ol style="margin:0;padding-left:20px;line-height:1.8">
      <li><b>İş ili</b> təqvim ili deyil — işə qəbul tarixinizdən (<b>{{ fd(d.employee.hireDate) }}</b>) hesablanan 12 aydır.</li>
      <li>Hər iş ili üçün hüquq = <b>əsas məzuniyyət</b> ({{ d.position?.baseLeaveDays ?? 21 }} gün) + <b>staja görə əlavə</b> (5–10 il: +2, 10–15 il: +4, 15+ il: +6) + <b>sosial / kollektiv müqavilə üzrə əlavələr</b> + HR düzəlişləri.</li>
      <li>Məzuniyyət <b>təqvim günləri</b> ilə sayılır, amma aradakı <b>bayram və qeyri-iş günləri sayılmır</b> (məzuniyyət uzanır).</li>
      <li>Silinmə <b>ən köhnə iş ilindən</b> başlayır (FIFO), həmin il daxilində əvvəl <b>əsas</b>, sonra <b>əlavə</b> günlər. Hər əmrdə hansı iş ilindən və hansı növdən silindiyi yazılır.</li>
      <li>Hər iş ili üzrə hissələrdən <b>biri ən azı 14 gün</b> olmalıdır. Balans <b>mənfiyə düşə bilməz</b>.</li>
    </ol>
  </div>
  <div class="grid g3">
    <div class="card"><h3>Bu günə olan balans: {{ num(d.totals.dueToday) }}</h3><div class="small muted">Bağlı iş illərinin qalığı + cari iş ilinin bu günə qədər mütənasib qazanılmış hissəsi − cari ildə istifadə.</div></div>
    <div class="card"><h3>Cari balans: {{ d.totals.current }}</h3><div class="small muted">Başlamış bütün iş illərinin hüququ − faktiki istifadə (təsdiqlənmiş planlar çıxılmadan).</div></div>
    <div class="card"><h3>İl sonu balansı: {{ d.totals.yearEnd }}</h3><div class="small muted">Cari balans − təsdiqlənmiş ({{ d.totals.reserved }}) − təsdiq gözləyən ({{ d.totals.pending }}) planlar. Yeni ərizə bu qədər gündən çox ola bilməz.</div></div>
  </div>
  <div v-for="w in d.workYears" :key="w.start" class="card" :id="'wy-'+w.start" :style="query?.wy===w.start?'outline:2px solid var(--red)':''">
    <h2>{{ fd(w.start) }} – {{ fd(w.end) }} iş ili <span class="pill" :class="w.status==='current'?'green':w.status==='closed'?'gray':'blue'">{{ w.status==='current'?'cari':w.status==='closed'?'bağlı':'gələcək' }}</span></h2>
    <div class="grid g2">
      <div>
        <div v-for="(c,i) in w.components" :key="i" class="explain-line"><span>{{ COMP[c.type] }}<div class="small muted">{{ c.source }}<span v-if="c.legalRef"> · {{ c.legalRef }}</span></div></span><b>{{ c.days>0?'+':'' }}{{ c.days }}</b></div>
        <div class="explain-line total"><span>= Hüquq</span><span>{{ w.entitlement }} gün</span></div>
      </div>
      <div>
        <div v-for="(c,i) in w.consumers" :key="i" class="explain-line"><span><a :href="c.kind==='order'?'#/order/'+c.id:'#/request/'+c.id">{{ c.kind==='order' ? 'Əmr №'+c.ref : 'Ərizə' }}</a> · {{ fd(c.startDate) }} <span class="small muted">({{ bucket[c.bucket] }}, {{ c.component==='base'?'əsas':'əlavə — '+COMP[c.component] }})</span></span><b>−{{ c.days }}</b></div>
        <div v-if="!w.consumers.length" class="muted small">Bu iş ilindən silinmə yoxdur</div>
        <div class="explain-line total"><span>= Qalıq</span><span>{{ w.remaining }} gün <span class="small muted">({{ w.remainingByKind.esas }} əsas + {{ w.remainingByKind.elave }} əlavə)</span></span></div>
      </div>
    </div>
  </div>
  <div v-if="d.adjustments.length" class="card"><h2>HR düzəlişləri</h2><table><tr v-for="a in d.adjustments" :key="a.id"><td>{{ fd(a.at) }}</td><td>{{ a.workYearStart }} iş ili</td><td><b>{{ a.days>0?'+':'' }}{{ a.days }}</b></td><td>{{ a.reason }}</td><td class="muted">{{ a.byName }}</td></tr></table></div>
  </template></div>`,
};
