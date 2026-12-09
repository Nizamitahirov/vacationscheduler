// Audit log
import { get } from '../api.js';
import { fdt, empName } from '../store.js';
const { ref, onMounted } = Vue;
export default {
  props: ['params', 'query'],
  setup() { const list = ref([]); onMounted(async () => { list.value = await get('/admin/audit'); }); return { list, fdt, empName }; },
  template: `<div><div class="page-head"><h1>Audit log</h1></div><div class="card table-wrap"><table><thead><tr><th>Vaxt</th><th>Kim</th><th>Əməliyyat</th><th>Obyekt</th><th>Dəyişiklik</th></tr></thead>
  <tbody><tr v-for="a in list" :key="a.id"><td class="nowrap">{{ fdt(a.at) }}</td><td>{{ a.actorEmployeeId ? empName(a.actorEmployeeId) : a.actorUid }}</td><td>{{ a.action }}</td><td class="small">{{ a.entity }} {{ a.entityId }}</td><td class="small"><code>{{ JSON.stringify(a.after) }}</code></td></tr></tbody></table></div></div>`,
};
