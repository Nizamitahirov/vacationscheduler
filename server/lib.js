// server/lib.js — firebase-admin, HTTP köməkçiləri
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';

export function parseServiceAccount(raw) {
  let txt = String(raw).trim();
  if ((txt.startsWith("'") && txt.endsWith("'")) || (txt.startsWith('"') && txt.endsWith('"') && !txt.startsWith('"{'))) txt = txt.slice(1, -1).trim();
  if (!txt.startsWith('{')) txt = Buffer.from(txt, 'base64').toString('utf8').trim();
  let sa;
  try { sa = JSON.parse(txt); } catch (e) {
    try { sa = JSON.parse(txt.replace(/\r?\n/g, '\\n')); } catch (e2) { throw new HttpError(500, 'FIREBASE_SERVICE_ACCOUNT JSON kimi oxunmadı — faylın tam mətnini ({ ... }) dəyişmədən yapışdırın'); }
  }
  if (!sa.private_key || !sa.client_email || !sa.project_id) throw new HttpError(500, 'FIREBASE_SERVICE_ACCOUNT-da private_key / client_email / project_id yoxdur');
  sa.private_key = sa.private_key.replace(/\\n/g, '\n');
  return sa;
}

function credentials() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) return parseServiceAccount(raw);
  if (process.env.FIREBASE_PRIVATE_KEY) {
    return { project_id: process.env.FIREBASE_PROJECT_ID, client_email: process.env.FIREBASE_CLIENT_EMAIL, private_key: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') };
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
  throw new HttpError(500, 'Server konfiqurasiya edilməyib: FIREBASE_SERVICE_ACCOUNT environment variable yoxdur');
}

let _db = null; let _auth = null; let _projectId = null;
export const projectId = () => _projectId;
export function admin() {
  if (!_db) {
    const sa = credentials(); _projectId = sa.project_id;
    const app = getApps()[0] || initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key }), projectId: sa.project_id });
    _db = getFirestore(app); _auth = getAuth(app);
    try { _db.settings({ ignoreUndefinedProperties: true }); } catch (e) { /* already set */ }
  }
  return { db: _db, auth: _auth, FieldValue };
}

export class HttpError extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
export const bad = (m, extra) => new HttpError(400, m, extra);
export const forbidden = (m = 'İcazə yoxdur') => new HttpError(403, m);
export const notFound = (m = 'Tapılmadı') => new HttpError(404, m);

export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') { try { return JSON.parse(req.body || '{}'); } catch (e) { throw bad('JSON səhvdir'); } }
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}');
    return req.body;
  }
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 5e6) throw bad('Sorğu çox böyükdür'); chunks.push(c); }
  const txt = Buffer.concat(chunks).toString('utf8');
  if (!txt) return {};
  try { return JSON.parse(txt); } catch (e) { throw bad('JSON səhvdir'); }
}

export async function loadAll(col, where) {
  const { db } = admin();
  let q = db.collection(col);
  if (where) for (const w of where) q = q.where(...w);
  const snap = await q.get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function getDoc(col, id) {
  const { db } = admin();
  const s = await db.collection(col).doc(id).get();
  return s.exists ? { id: s.id, ...s.data() } : null;
}
export function nowISO() { return new Date().toISOString(); }
export function newId(col) { return admin().db.collection(col).doc().id; }
