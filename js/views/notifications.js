// Bildirişlər
import { get, post } from '../api.js';
import { state, fdt } from '../store.js';
const { ref, onMounted } = Vue;
export default {
  props: ['params', 'query'],
  setup() {
    const list = ref([]); const load = async () => { list.value = await get('/notifications'); };
    onMounted(load);
    const open = async (n) => { if (!n.readAt) { await post('/notifications/read', { ids: [n.id] }); state.unread = Math.max(0, state.unread - 1); } if (n.link) location.hash = n.link; else load(); };
    const all = async () => { await post('/notifications/read', { all: true }); state.unread = 0; load(); };
    return { list, open, all, fdt };
  },
  template: `<div><div class="page-head"><h1>Bildirişlər</h1><button class="btn" @click="all">Hamısını oxunmuş et</button></div>
  <div class="card"><div v-if="!list.length" class="muted">Bildiriş yoxdur</div>
    <div v-for="n in list" :key="n.id" class="alert" :class="n.severity==='error'?'error':n.severity==='warning'?'warning':n.severity==='success'?'success':'info'" style="cursor:pointer" :style="n.readAt?'opacity:.6':''" @click="open(n)">
      <div class="row" style="justify-content:space-between"><b>{{ n.title }}</b><span class="small nowrap">{{ fdt(n.createdAt) }} <span class="pill gray">{{ n.code }}</span></span></div><div class="small">{{ n.body }}</div></div></div></div>`,
};
