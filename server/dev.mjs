// server/dev.mjs — lokal inkişaf serveri: statik fayllar + /api (Vercel olmadan)
// İstifadə: FIREBASE_SERVICE_ACCOUNT="$(cat sa.json)" CHATBOT_PASSWORD=2026 GROQ_API_KEY=... node server/dev.mjs
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { handle } from './routes.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const port = Number(process.env.PORT || 3000);
http.createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) return handle(req, res);
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || /\/(server|node_modules|tests|scripts|\.git)\//.test(f.slice(root.length) + '/') || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('Not found'); }
  res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}`));
