// js/chatbot.js — NextGen Məzuniyyət AI köməkçisi (parolla qorunur, parol serverdə yoxlanılır)
import { post } from './api.js';
const { ref, nextTick } = Vue;
export const Chatbot = {
  setup() {
    const open = ref(false); const token = ref(sessionStorage.getItem('chatToken') || ''); const pw = ref(''); const err = ref('');
    const msgs = ref(JSON.parse(sessionStorage.getItem('chatMsgs') || '[]')); const input = ref(''); const busy = ref(false); const body = ref(null);
    const scroll = () => nextTick(() => { if (body.value) body.value.scrollTop = body.value.scrollHeight; });
    const auth = async () => { err.value = ''; try { const r = await post('/chat/auth', { password: pw.value }); token.value = r.token; sessionStorage.setItem('chatToken', r.token); pw.value = ''; } catch (e) { err.value = e.message; } };
    const send = async (text) => {
      const q = (text || input.value).trim(); if (!q || busy.value) return;
      msgs.value.push({ role: 'user', content: q }); input.value = ''; busy.value = true; scroll();
      try { const r = await post('/chat', { token: token.value, messages: msgs.value }); msgs.value.push({ role: 'assistant', content: r.reply, model: r.model }); }
      catch (e) { if (e.status === 401 && /parol/i.test(e.message)) { token.value = ''; sessionStorage.removeItem('chatToken'); } msgs.value.push({ role: 'assistant', content: '⚠ ' + e.message }); }
      busy.value = false; sessionStorage.setItem('chatMsgs', JSON.stringify(msgs.value.slice(-30))); scroll();
    };
    const clear = () => { msgs.value = []; sessionStorage.removeItem('chatMsgs'); };
    const examples = ['Balansım nə qədərdir və necə formalaşıb?', 'Gross 2000 AZN-in neti 2026-da nə qədərdir?', 'İyulun 6-dan 14 gün çıxsam nə qədər məzuniyyət haqqı alaram?', 'Komandamda avqustda kim məzuniyyətdədir?'];
    return { open, token, pw, err, msgs, input, busy, body, auth, send, clear, examples, scroll };
  },
  template: `
  <button class="chat-fab" @click="open=!open; scroll()">✦ NextGen</button>
  <div v-if="open" class="chat-panel">
    <div class="head"><span>✦ NextGen — Məzuniyyət köməkçisi</span><span><button class="btn sm" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.4)" @click="clear">Təmizlə</button> <button class="btn sm" style="background:transparent;color:#fff;border:none" @click="open=false">✕</button></span></div>
    <form v-if="!token" @submit.prevent="auth" style="flex-direction:column;border:none;padding:20px">
      <div>Chatbot parolla qorunur.</div>
      <input v-model="pw" type="password" placeholder="Parol" autofocus>
      <div v-if="err" class="alert error">{{ err }}</div>
      <button class="btn primary">Daxil ol</button>
    </form>
    <template v-else>
      <div class="body" ref="body">
        <div v-if="!msgs.length" class="muted small">Sual verin — balans, məzuniyyət haqqı, Gross→Net 2026, bayramlar, komanda.<div style="margin-top:8px;display:flex;flex-direction:column;gap:6px"><button v-for="e in examples" :key="e" class="btn sm" style="justify-content:flex-start;text-align:left" @click="send(e)">{{ e }}</button></div></div>
        <div v-for="(m,i) in msgs" :key="i" class="msg" :class="m.role">{{ m.content }}<div v-if="m.model" class="small muted" style="margin-top:4px">{{ m.model }}</div></div>
        <div v-if="busy" class="msg assistant muted">Yazır…</div>
      </div>
      <form @submit.prevent="send()"><input v-model="input" placeholder="Sualınızı yazın…"><button class="btn primary" :disabled="busy">➤</button></form>
    </template>
  </div>`,
};
