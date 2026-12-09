// Ayarlar (HR Admin): qaydalar, kampaniyalar, vergi, maaş importu, gündəlik iş
import { get, post, put } from '../api.js';
import { state, fd, toast } from '../store.js';
const { ref, reactive, onMounted } = Vue;
export default {
  props: ['params', 'query'],
  setup() {
    const s = reactive(JSON.parse(JSON.stringify(state.me.settings)));
    const tab = ref('rules');
    const save = async () => { try { const body = { ...s }; for (const k of ['reminderDaysBefore']) if (typeof body[k] === 'string') body[k] = body[k].split(',').map(Number).filter(Boolean); await put('/admin/settings', body); toast('Ayarlar saxlanıldı', 'success'); await window.__reloadMe(); } catch (e) { toast(e.message, 'error'); } };
    const camp = reactive({ year: Number(state.me.today.slice(0, 4)) + 1, opensAt: state.me.today, closesAt: '', coverageLimitPct: s.planCoverageLimitPct });
    const openCamp = async () => { try { await post('/admin/campaigns', camp); toast('Kampaniya açıldı, hamıya bildiriş göndərildi', 'success'); await window.__reloadMe(); } catch (e) { toast(e.message, 'error'); } };
    const taxJson = ref(''); const taxYear = ref(2026);
    const loadTax = async () => { const all = await get('/admin/taxrules'); taxJson.value = JSON.stringify(all[String(taxYear.value)] || all[Object.keys(all).pop()], null, 2); };
    const saveTax = async () => { try { await put(`/admin/taxrules/${taxYear.value}`, JSON.parse(taxJson.value)); toast('Vergi qaydaları saxlanıldı', 'success'); } catch (e) { toast(e.message, 'error'); } };
    const daily = ref(null); const runDate = ref(state.me.today);
    const runDaily = async () => { try { daily.value = await post('/admin/run-daily', { date: runDate.value }); toast('Gündəlik iş tamamlandı', 'success'); } catch (e) { toast(e.message, 'error'); } };
    const payrollRes = ref(null);
    const payrollFile = async (ev) => { const f = ev.target.files[0]; if (!f) return; const wb = window.XLSX.read(await f.arrayBuffer()); const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { raw: false, defval: '' }); try { payrollRes.value = await post('/admin/payroll', { rows }); toast(`${payrollRes.value.imported} sətir import edildi`, payrollRes.value.errors.length ? 'error' : 'success'); } catch (e) { toast(e.message, 'error'); } };
    onMounted(loadTax);
    return { s, tab, save, camp, openCamp, taxJson, taxYear, loadTax, saveTax, daily, runDate, runDaily, payrollFile, payrollRes, state, fd };
  },
  template: `<div>
  <div class="page-head"><div><h1>Ayarlar</h1></div></div>
  <div class="card"><div class="tabs"><button v-for="(l,k) in {rules:'Qaydalar və limitlər', campaign:'Plan kampaniyası', tax:'Vergi qaydaları', payroll:'Maaş tarixçəsi', jobs:'Gündəlik iş'}" :key="k" :class="{active:tab===k}" @click="tab=k">{{ l }}</button></div>
  <div v-if="tab==='rules'" class="grid g3">
    <label class="f">Şirkət adı (əmrdə)<input v-model="s.companyName"></label>
    <label class="f">Əmri imzalayanın vəzifəsi<input v-model="s.orderSignerTitle"></label>
    <label class="f">Plan limiti, % (0 — tətbiq edilmir)<input type="number" v-model.number="s.planCoverageLimitPct"></label>
    <label class="f">Plan xatırlatması — hər N gündən bir<input type="number" v-model.number="s.coverageReminderEveryDays"></label>
    <label class="f">"Sən çıxmalısan" xatırlatması (gün əvvəl, vergüllə)<input v-model="s.reminderDaysBefore"></label>
    <label class="f">Eskalasiya (gün əvvəl)<input type="number" v-model.number="s.escalationDaysBefore"></label>
    <label class="f">Avtomatik əmr — başlamadan neçə gün əvvəl<input type="number" v-model.number="s.orderLeadDays"></label>
    <label class="f">Ərizə ən tezi neçə iş günü sonraya<input type="number" v-model.number="s.minLeadDays"></label>
    <label class="f">İlk məzuniyyət — işə qəbuldan neçə ay sonra<input type="number" v-model.number="s.firstLeaveAfterMonths"></label>
    <label class="f">Minimum hissə (gün)<input type="number" v-model.number="s.minPartDays"></label>
    <label class="f">Komandada eyni vaxtda maksimum, %<input type="number" v-model.number="s.maxConcurrentPct"></label>
    <label class="f">Komandada eyni vaxtda maksimum, nəfər (0 — yox)<input type="number" v-model.number="s.maxConcurrentCount"></label>
    <label class="f">Orta gün sayı (ay)<input type="number" step="0.1" v-model.number="s.avgDaysInMonth"></label>
    <label class="f">Köhnə qalıq xəbərdarlığı (il)<input type="number" v-model.number="s.carryOverAlertYears"></label>
    <label class="f">Təsdiq zənciri<select v-model="s.approvalChain"><option :value="['hr','line_manager']">HR yoxlaması → Line Manager</option><option :value="['line_manager']">Yalnız Line Manager</option></select></label>
    <label class="row small"><input type="checkbox" v-model="s.requireConfirmationForOrder"> Əmr üçün əməkdaşın "çıxıram" təsdiqi məcburidir</label>
    <label class="row small"><input type="checkbox" v-model="s.showPayOnOrder"> Əmrdə təxmini məbləği göstər</label>
    <div class="small muted" style="grid-column:1/-1">Məzuniyyət günlərindən çıxılan gün tipləri: {{ s.excludeFromLeaveTypes.join(', ') }} · Staj qaydaları: {{ s.seniorityRules.map(r=>r.minYears+'+ il → +'+r.days).join(', ') }}</div>
    <div><button class="btn primary" @click="save">Saxla</button></div>
  </div>
  <div v-if="tab==='campaign'">
    <table style="margin-bottom:12px"><thead><tr><th>İl</th><th>Açılış</th><th>Son tarix</th><th>Limit</th><th>Status</th></tr></thead><tr v-for="c in state.me.campaigns" :key="c.year"><td>{{ c.year }}</td><td>{{ fd(c.opensAt) }}</td><td>{{ fd(c.closesAt) }}</td><td>{{ c.coverageLimitPct }}%</td><td>{{ c.status }}</td></tr></table>
    <div class="row"><label class="f">İl<input type="number" v-model.number="camp.year" style="width:90px"></label><label class="f">Açılış<input type="date" v-model="camp.opensAt"></label><label class="f">Son tarix<input type="date" v-model="camp.closesAt"></label><label class="f">Limit %<input type="number" v-model.number="camp.coverageLimitPct" style="width:80px"></label><button class="btn primary" @click="openCamp">Kampaniyanı aç</button></div>
  </div>
  <div v-if="tab==='tax'"><div class="row" style="margin-bottom:8px"><label class="f">İl<input type="number" v-model.number="taxYear" style="width:90px"></label><button class="btn" @click="loadTax">Yüklə</button><button class="btn primary" @click="saveTax">Saxla</button></div>
    <div class="small muted">incomeTax: [{from,to,rate,fixed}] — vergi = fixed + (gross − from) × rate. employee/employer: hər hissəyə öz dərəcəsi. "verified": true — mühasibat təsdiqlədikdən sonra.</div>
    <textarea v-model="taxJson" rows="24" style="width:100%;font-family:monospace;font-size:12px"></textarea></div>
  <div v-if="tab==='payroll'"><p class="small">Excel sütunları: <code>tabelNo, month (YYYY-MM), gross, includedInAverage</code>. Orta əmək haqqı hesablaması üçün son 12 ay.</p><input type="file" accept=".xlsx,.xls,.csv" @change="payrollFile"><div v-if="payrollRes" class="small" style="margin-top:8px">Import: {{ payrollRes.imported }}<div v-for="e in payrollRes.errors" :key="e.row" style="color:var(--danger)">Sətir {{ e.row }}: {{ e.error }}</div></div></div>
  <div v-if="tab==='jobs'"><p class="small">Gündəlik iş hər gün 07:00 (Bakı) avtomatik işləyir (Vercel Cron): xatırlatmalar, T−5 avtomatik əmrlər, status keçidləri, plan faizi və köhnə qalıq bildirişləri. Burada əl ilə işə salmaq olar.</p>
    <div class="row"><input type="date" v-model="runDate"><button class="btn primary" @click="runDaily">İndi işə sal</button></div><pre v-if="daily" class="card small" style="margin-top:10px">{{ JSON.stringify(daily, null, 2) }}</pre></div>
  </div></div>`,
};
