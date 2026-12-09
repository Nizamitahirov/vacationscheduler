// Əmrlər reyestri + köhnə əmrlərin importu
import { get, post } from '../api.js';
import { state, fd, toast, isHr, ORDER_STATUS, COMP } from '../store.js';
import { Modal, exportXlsx } from '../components.js';
const { ref, computed, onMounted } = Vue;
const TEMPLATE_COLS = ['tabelNo', 'number', 'date', 'startDate', 'endDate', 'leaveDays', 'wyStart', 'baseDays', 'extraDays', 'extraType', 'note'];
export default {
  props: ['params', 'query'], components: { Modal },
  setup() {
    const list = ref([]); const q = ref(''); const st = ref(''); const src = ref(''); const year = ref('');
    const load = async () => { list.value = await get('/orders'); };
    onMounted(load);
    const rows = computed(() => list.value.filter((o) => (!q.value || (o.employeeName + ' ' + o.number).toLowerCase().includes(q.value.toLowerCase())) && (!st.value || o.status === st.value) && (!src.value || o.source === src.value) && (!year.value || (o.date || '').startsWith(year.value))));
    const imp = ref(null); const preview = ref(null); const busy = ref(false);
    const parseFile = async (ev) => {
      const f = ev.target.files[0]; if (!f) return;
      const wb = window.XLSX.read(await f.arrayBuffer(), { cellDates: true });
      const raw = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false, dateNF: 'yyyy-mm-dd' });
      const iso = (v) => { if (!v) return ''; if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); const m = String(v).match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : v; };
      imp.value = raw.map((r) => ({ ...r, date: iso(r.date), startDate: iso(r.startDate), endDate: iso(r.endDate), wyStart: iso(r.wyStart), leaveDays: Number(r.leaveDays), baseDays: r.baseDays === '' ? undefined : Number(r.baseDays), extraDays: r.extraDays === '' ? 0 : Number(r.extraDays) }));
      preview.value = await post('/orders/import', { rows: imp.value, dryRun: true });
    };
    const doImport = async () => { busy.value = true; try { const r = await post('/orders/import', { rows: imp.value }); if (r.imported != null) { toast(`${r.imported} əmr import edildi`, 'success'); imp.value = null; preview.value = null; load(); } else preview.value = r; } catch (e) { toast(e.message, 'error'); } busy.value = false; };
    const template = () => exportXlsx('emrler-import-sablonu', [{ tabelNo: '1008', number: 'ƏMR-2025-117', date: '2025-06-25', startDate: '2025-07-01', endDate: '', leaveDays: 14, wyStart: '2024-07-20', baseDays: 14, extraDays: 0, extraType: 'seniority', note: 'Köhnə sistemdən' }]);
    const xls = () => exportXlsx('emrler', rows.value.map((o) => ({ '№': o.number, 'Tarix': o.date, 'Növ': o.type === 'cancel' ? 'Ləğv' : 'Məzuniyyət', 'Əməkdaş': o.employeeName, 'Başlama': o.startDate, 'Bitmə': o.endDate, 'Gün': o.leaveDays, 'Silinmə': (o.deductions || []).map((d) => `${d.wyStart}: ${d.days} (${COMP[d.component]})`).join('; '), 'Ödəniş': o.payoutOption, 'Status': (ORDER_STATUS[o.status] || [o.status])[0], 'Mənbə': o.source })));
    return { list, rows, q, st, src, year, imp, preview, parseFile, doImport, busy, template, xls, fd, isHr, ORDER_STATUS, COMP, TEMPLATE_COLS };
  },
  template: `<div>
  <div class="page-head"><div><h1>Əmrlər</h1><div class="muted">Sistemdə yaradılan və artıq verilmiş (import edilən) bütün əmrlərin uçotu</div></div>
    <div class="row"><button class="btn" @click="xls">⬇ Excel</button><button v-if="isHr()" class="btn primary" @click="imp=[]">⬆ Köhnə əmrləri import et</button></div></div>
  <div class="card">
    <div class="row" style="margin-bottom:10px"><input v-model="q" placeholder="Ad və ya №…"><select v-model="st"><option value="">Bütün statuslar</option><option v-for="(v,k) in ORDER_STATUS" :key="k" :value="k">{{ v[0] }}</option></select>
      <select v-model="src"><option value="">Bütün mənbələr</option><option value="system">Sistem (avtomatik)</option><option value="manual">HR (əl ilə)</option><option value="import">Import</option></select><input v-model="year" placeholder="İl" style="width:80px"></div>
    <div class="table-wrap"><table><thead><tr><th>№</th><th>Tarix</th><th>Əməkdaş</th><th>Məzuniyyət</th><th class="right">Gün</th><th>İş ili / əsas-əlavə</th><th>Ödəniş</th><th>Status</th><th>Mənbə</th></tr></thead>
    <tbody><tr v-for="o in rows" :key="o.id" class="click" @click="go('#/order/'+o.id)"><td class="nowrap"><b>{{ o.number }}</b><div v-if="o.type==='cancel'" class="small" style="color:var(--danger)">ləğv: {{ o.cancelsNumber }}</div></td><td class="nowrap">{{ fd(o.date) }}</td><td>{{ o.employeeName }}</td><td class="nowrap small">{{ fd(o.startDate) }} – {{ fd(o.endDate) }}</td><td class="right">{{ o.leaveDays }}</td>
      <td class="small"><div v-for="(x,i) in o.deductions||[]" :key="i">{{ (x.wyStart||'').slice(0,4) }}–{{ (x.wyEnd||'').slice(0,4) }}: {{ x.days }} ({{ x.component==='base'?'əsas':'əlavə' }})</div></td>
      <td class="small">{{ o.type==='grant' ? (o.payoutOption==='with_salary'?'ay sonu maaşla':'əvvəl') : '' }}</td><td><span class="pill" :class="(ORDER_STATUS[o.status]||[])[1]">{{ (ORDER_STATUS[o.status]||[o.status])[0] }}</span></td><td class="small">{{ {system:'sistem',manual:'HR',import:'import'}[o.source] }}</td></tr>
    <tr v-if="!rows.length"><td colspan="9" class="muted">Əmr tapılmadı</td></tr></tbody></table></div>
  </div>
  <Modal v-if="imp" title="Artıq verilmiş əmrlərin importu" @close="imp=null;preview=null">
    <p class="small">Excel/CSV faylı sütunları: <code>{{ TEMPLATE_COLS.join(', ') }}</code>. Tarixlər YYYY-MM-DD. <code>wyStart</code> (iş ilinin başlanğıcı) boşdursa, silinmə avtomatik FIFO ilə hesablanır. <button class="btn link sm" @click="template">Şablonu yüklə</button></p>
    <input type="file" accept=".xlsx,.xls,.csv" @change="parseFile">
    <div v-if="preview" style="margin-top:12px">
      <div class="alert" :class="preview.ok?'success':'error'">{{ preview.ok ? 'Bütün sətirlər düzgündür: '+preview.rows.length : 'Xətalar var — düzəldib yenidən yükləyin' }}</div>
      <div class="table-wrap" style="max-height:300px"><table><thead><tr><th>#</th><th>Tabel</th><th>Əmr №</th><th>İşçi</th><th>Silinmə / xəta</th></tr></thead>
        <tbody><tr v-for="r in preview.rows" :key="r.row"><td>{{ r.row }}</td><td>{{ r.tabelNo }}</td><td>{{ r.number }}</td><td>{{ r.employee }}</td><td class="small"><div v-for="e in r.errors" :key="e" style="color:var(--danger)">{{ e }}</div><div v-for="(x,i) in r.deductions||[]" :key="i">{{ x.wyStart }}: {{ x.days }} ({{ COMP[x.component] }})</div></td></tr></tbody></table></div>
      <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" :disabled="!preview.ok||busy" @click="doImport">Import et</button></div>
    </div>
  </Modal></div>`,
};
