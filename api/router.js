// api/router.js — bütün /api/* sorğuları üçün tək Vercel funksiyası (vercel.json rewrite)
import { handle } from '../server/routes.js';
export default function handler(req, res) { return handle(req, res); }
