// İstehsalat təqvimi (HR Admin redaktə edir)
import { put } from '../api.js';
import { state, fd, monthName, toast, has } from '../store.js';
import { addDays, dow } from '../../shared/dates.js';
import { makeCalendar } from '../../shared/calendar.js';
import { Modal } from '../components.js';
const { ref, computed } = Vue;
const TYPES = { holiday: 'Bayram', mourning: 'Hüzn günü (qeyri-iş)', nonworking_transfer: 'Köçürülmüş istirahət günü', working_transfer: 'Köçürülmüş iş günü (həftəsonu işlənir)', preholiday_short: 'Bayramqabağı qısaldılmış gün' };
export default {
  props: ['params', 'query'], components: { Modal },
  setup() {
    const years = Object.keys(state.me.calendars).sort();
    const year = ref(Number(state.me.today.slice(0, 4)));
    const doc = computed(() => state.me.calendars[String(year.value)] || null);
    const draft = ref(null); const edit = ref(null);
    const startEdit = () => { draft.value = JSON.parse(JSON.stringify(doc.value || { year: year.value, days: {}, decreeRef: '', verified: false })); };
    const cal = computed(() => makeCalendar(draft.value ? { [year.value]: draft.value } : state.me.calendars, { excludeFromLeaveTypes: state.me.settings.excludeFromLeaveTypes }));
    const months = computed(() => Array.from({ length: 12 }, (_, m) => { const first = `${year.value}-${String(m + 1).padStart(2, '0')}-01`; const cells = Array((dow(first) + 6) % 7).fill(null); for (let x = first; x.slice(5, 7) === first.slice(5, 7); x = addDays(x, 1)) cells.push(x); return { m, cells }; }));
    const cls = (d) => { const i = cal.value.info(d); if (i) return { holiday: 'hol', mourning: 'hol', nonworking_transfer: 'tr', working_transfer: 'wt', preholiday_short: 'wt' }[i.type]; return cal.value.isWeekend(d) ? 'we' : ''; };
    const stats = computed(() => cal.value.workingStats(year.value));
    const list = computed(() => Object.entries((draft.value || doc.value)?.days || {}).sort());
    const click = (d) => { if (!d || !draft.value) return; const i = draft.value.days[d]; edit.value = { date: d, type: i?.type || 'holiday', nameAz: i?.nameAz || '', nameEn: i?.nameEn || '' }; };
    const applyDay = () => { const e = edit.value; draft.value.days[e.date] = { type: e.type, nameAz: e.nameAz, nameEn: e.nameEn || e.nameAz }; edit.value = null; };
    const removeDay = () => { delete draft.value.days[edit.value.date]; edit.value = null; };
    const save = async () => { try { await put(`/admin/calendar/${year.value}`, draft.value); toast('Təqvim saxlanıldı', 'success'); draft.value = null; await window.__reloadMe(); } catch (e) { toast(e.message, 'error'); } };
    const copyPrev = () => { const p = state.me.calendars[String(year.value - 1)]; if (!p) return toast('Əvvəlki il yoxdur', 'error'); draft.value = { year: year.value, decreeRef: '', verified: false, days: {} }; for (const [d, v] of Object.entries(p.days)) if (['holiday', 'mourning'].includes(v.type) && !/təxmini|Ramazan|Qurban/i.test(v.nameAz)) draft.value.days[String(year.value) + d.slice(4)] = { ...v }; toast('Sabit bayramlar köçürüldü. Dini bayramları və köçürmələri əlavə edin.'); };
    return { year, years, doc, draft, startEdit, months, cls, stats, list, click, edit, applyDay, removeDay, save, copyPrev, TYPES, fd, monthName, has, state };
  },
  template: `<div>
  <div class="page-head"><div><h1>İstehsalat təqvimi {{ year }}</h1><div class="muted">{{ doc?.decreeRef }}</div></div>
    <div class="row"><button class="btn sm" @click="year--;draft=null">‹</button><b>{{ year }}</b><button class="btn sm" @click="year++;draft=null">›</button>
      <template v-if="has('hr_admin')"><button v-if="!draft" class="btn" @click="startEdit">✎ Redaktə</button><button v-if="!draft && !doc" class="btn" @click="copyPrev">Əvvəlki ildən kopyala</button><button v-if="draft" class="btn primary" @click="save">Saxla</button><button v-if="draft" class="btn" @click="draft=null">İmtina</button></template></div></div>
  <div v-if="!doc && !draft" class="alert warning">{{ year }} ili üçün təqvim daxil edilməyib.</div>
  <div v-if="doc && !doc.verified" class="alert warning">Bu təqvim hələ rəsmi qərarla <b>təsdiqlənməyib</b> — Nazirlər Kabinetinin qərarı ilə yoxlayın.</div>
  <div v-if="draft" class="card row"><label class="f" style="flex:1">Rəsmi qərar istinadı<input v-model="draft.decreeRef"></label><label class="row small"><input type="checkbox" v-model="draft.verified"> Rəsmi qərarla təsdiqlənib</label><span class="small muted">Günə klikləyin — tipini dəyişin.</span></div>
  <div class="legend" style="margin-bottom:8px"><span><i style="background:var(--holiday)"></i>Bayram / hüzn</span><span><i style="background:#FFE4CC"></i>Köçürülmüş istirahət</span><span><i style="background:var(--weekend)"></i>Həftəsonu</span><span><i style="outline:1px solid var(--info)"></i>Köçürülmüş iş günü</span></div>
  <div class="months">
    <div v-for="mm in months" :key="mm.m" class="month"><div class="mh">{{ monthName(mm.m) }} <span class="small muted" style="float:right">{{ stats[mm.m].working }} iş günü · {{ stats[mm.m].hours }} saat</span></div>
      <div class="days"><div v-for="w in ['B.e','Ç.a','Ç','C.a','C','Ş','B']" :key="w" class="small muted center">{{ w }}</div><div v-for="(d,i) in mm.cells" :key="i" class="d" :class="d?cls(d):''" :title="d && (draft||doc)?.days[d]?.nameAz" @click="click(d)">{{ d ? Number(d.slice(8)) : '' }}</div></div></div>
  </div>
  <div class="card" style="margin-top:16px"><h2>Bayram və qeyri-iş günləri</h2><div class="small muted" style="margin-bottom:6px">İl üzrə: {{ stats.reduce((s,m)=>s+m.working,0) }} iş günü, {{ stats.reduce((s,m)=>s+m.hours,0) }} iş saatı (40 saatlıq həftə)</div>
    <table><tr v-for="[d,v] in list" :key="d"><td class="nowrap">{{ fd(d) }}</td><td>{{ v.nameAz }}</td><td class="small muted">{{ TYPES[v.type] }}</td></tr></table></div>
  <Modal v-if="edit" :title="fd(edit.date)" @close="edit=null">
    <label class="f">Tip<select v-model="edit.type"><option v-for="(l,k) in TYPES" :key="k" :value="k">{{ l }}</option></select></label>
    <label class="f">Ad (AZ)<input v-model="edit.nameAz"></label><label class="f">Ad (EN)<input v-model="edit.nameEn"></label>
    <div class="row" style="justify-content:space-between;margin-top:10px"><button class="btn danger" @click="removeDay">Adi gün et</button><button class="btn primary" @click="applyDay">Tətbiq et</button></div>
  </Modal></div>`,
};
