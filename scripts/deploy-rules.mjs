// scripts/deploy-rules.mjs — firestore.rules faylını Firebase Rules API ilə yükləyir (firebase CLI olmadan)
// İstifadə: GOOGLE_APPLICATION_CREDENTIALS=/path/sa.json node scripts/deploy-rules.mjs
import fs from 'fs'; import crypto from 'crypto';
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
const now = Math.floor(Date.now() / 1000); const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/firebase', aud: sa.token_uri, iat: now, exp: now + 3600 });
const jwt = unsigned + '.' + crypto.sign('RSA-SHA256', Buffer.from(unsigned), sa.private_key).toString('base64url');
const tok = (await (await fetch(sa.token_uri, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) })).json()).access_token;
const P = sa.project_id; const H = { authorization: `Bearer ${tok}`, 'content-type': 'application/json' };
const content = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const rs = await (await fetch(`https://firebaserules.googleapis.com/v1/projects/${P}/rulesets`, { method: 'POST', headers: H, body: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content }] } }) })).json();
if (!rs.name) { console.error(rs); process.exit(1); }
const relName = `projects/${P}/releases/cloud.firestore`;
let r = await fetch(`https://firebaserules.googleapis.com/v1/${relName}`, { method: 'PATCH', headers: H, body: JSON.stringify({ release: { name: relName, rulesetName: rs.name } }) });
if (r.status === 404) r = await fetch(`https://firebaserules.googleapis.com/v1/projects/${P}/releases`, { method: 'POST', headers: H, body: JSON.stringify({ name: relName, rulesetName: rs.name }) });
console.log(r.status, await r.text());
