// js/components.js — ümumi komponentlər
import { state, statusLabel, statusColor, fd } from './store.js';
const { ref, onMounted, onBeforeUnmount, watch } = Vue;

export const StatusPill = { props: ['s'], setup() { return { statusLabel, statusColor }; }, template: `<span class="pill" :class="statusColor(s)">{{ statusLabel(s) }}</span>` };

export const RuleList = {
  props: ['results'],
  template: `<div><div v-for="(r,i) in results||[]" :key="i" class="alert" :class="r.level==='error'?'error':r.level==='warning'?'warning':'info'"><b class="code">{{ r.code }}</b>{{ r.message }}</div></div>`,
};

export const Modal = {
  props: ['title'], emits: ['close'],
  template: `<div class="modal-bg" @click.self="$emit('close')"><div class="modal"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">{{ title }}</h2><button class="btn link" @click="$emit('close')">✕</button></div><slot></slot></div></div>`,
};

export const SignaturePad = {
  emits: ['update:modelValue'], props: ['modelValue'],
  setup(props, { emit }) {
    const cv = ref(null); let ctx = null; let drawing = false; let dirty = false;
    const resize = () => { const c = cv.value; if (!c) return; const r = c.getBoundingClientRect(); c.width = r.width * 2; c.height = r.height * 2; ctx = c.getContext('2d'); ctx.scale(2, 2); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111'; };
    const pos = (e) => { const r = cv.value.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e) => { drawing = true; cv.value.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); };
    const move = (e) => { if (!drawing) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); dirty = true; };
    const up = () => { if (!drawing) return; drawing = false; if (dirty) emit('update:modelValue', cv.value.toDataURL('image/png')); };
    const clear = () => { ctx.clearRect(0, 0, cv.value.width, cv.value.height); dirty = false; emit('update:modelValue', null); };
    onMounted(() => { resize(); });
    return { cv, down, move, up, clear };
  },
  template: `<div><canvas ref="cv" class="sig-canvas" @pointerdown="down" @pointermove="move" @pointerup="up" @pointerleave="up"></canvas><div class="row small muted" style="justify-content:space-between"><span>Barmaq, qələm və ya siçanla imza atın</span><button type="button" class="btn link sm" @click="clear">Təmizlə</button></div></div>`,
};

export const ChartBox = {
  props: ['config', 'height'],
  setup(props) {
    const el = ref(null); let chart = null;
    const draw = () => { if (chart) chart.destroy(); if (el.value && window.Chart && props.config) chart = new window.Chart(el.value, JSON.parse(JSON.stringify(props.config))); };
    onMounted(draw); watch(() => props.config, draw, { deep: true }); onBeforeUnmount(() => chart && chart.destroy());
    return { el };
  },
  template: `<div :style="{height: (height||240)+'px', position:'relative'}"><canvas ref="el"></canvas></div>`,
};

export const Progress = {
  props: ['pct', 'limit'],
  template: `<div class="progress" :class="{ok: !limit || pct>=limit}"><div :style="{width: Math.min(100,pct)+'%'}"></div><span v-if="limit" class="mark" :style="{left: limit+'%'}" :title="'Limit '+limit+'%'"></span></div>`,
};

export function exportXlsx(name, rows) {
  if (!window.XLSX) return alert('Excel kitabxanası yüklənmədi');
  const ws = window.XLSX.utils.json_to_sheet(rows); const wb = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(wb, ws, 'Data'); window.XLSX.writeFile(wb, `${name}.xlsx`);
}
export { fd };
