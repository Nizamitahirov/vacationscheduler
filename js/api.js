// js/api.js — server API çağırışları
import { idToken } from './auth.js';
export async function api(path, { method = 'GET', body } = {}) {
  const tok = await idToken();
  const r = await fetch('/api' + path, { method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await r.json(); } catch (e) { data = { error: `Server cavabı oxunmadı (${r.status})` }; }
  if (!r.ok) { const e = new Error(data?.error || `Xəta ${r.status}`); e.status = r.status; e.data = data; throw e; }
  return data;
}
export const get = (p) => api(p);
export const post = (p, body) => api(p, { method: 'POST', body });
export const put = (p, body) => api(p, { method: 'PUT', body });
