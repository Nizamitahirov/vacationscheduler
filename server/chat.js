// server/chat.js — NextGen Məzuniyyət köməkçisi (Groq, tool calling). Parol serverdə yoxlanılır.
import crypto from 'crypto';
import { bad, HttpError, loadAll } from './lib.js';
import { balanceFor, config, employees, fullName, taxRulesFor, today, canSeeEmployee, seesAll } from './domain.js';
import { grossToNet, netToGross } from '../shared/tax.js';
import { estimateVacationPay } from '../shared/pay.js';
import { overlaps, addDays } from '../shared/dates.js';

const GROQ = 'https://api.groq.com/openai/v1/chat/completions';
const MODELS = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'];
const fails = new Map();

const secret = () => process.env.CHATBOT_TOKEN_SECRET || process.env.CRON_SECRET || 'dev-only-secret-change-me';
function sign(payload) { const b = Buffer.from(JSON.stringify(payload)).toString('base64url'); return b + '.' + crypto.createHmac('sha256', secret()).update(b).digest('base64url'); }
function verify(tok) {
  if (!tok || typeof tok !== 'string') return false;
  const [b, s] = tok.split('.');
  const exp = crypto.createHmac('sha256', secret()).update(b || '').digest('base64url');
  if (!s || s.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(exp))) return false;
  try { return JSON.parse(Buffer.from(b, 'base64url').toString()).exp > Date.now(); } catch (e) { return false; }
}

export async function chatAuth(req, body) {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0] || 'local';
  const f = fails.get(ip) || { n: 0, until: 0 };
  if (f.until > Date.now()) throw new HttpError(429, 'Çox səhv cəhd. 15 dəqiqə sonra yenidən yoxlayın.');
  const expected = process.env.CHATBOT_PASSWORD;
  if (!expected) throw new HttpError(500, 'CHATBOT_PASSWORD təyin edilməyib');
  const a = crypto.createHash('sha256').update(String(body.password || '')).digest();
  const e = crypto.createHash('sha256').update(expected).digest();
  if (!crypto.timingSafeEqual(a, e)) {
    f.n++; if (f.n >= 5) { f.until = Date.now() + 15 * 60000; f.n = 0; } fails.set(ip, f);
    throw new HttpError(401, 'Parol səhvdir');
  }
  fails.delete(ip);
  return { token: sign({ exp: Date.now() + 12 * 3600000 }) };
}

const TOOLS = [
  { type: 'function', function: { name: 'get_balance', description: 'İstifadəçinin (və ya icazəsi olan işçinin) məzuniyyət balansı, iş illəri üzrə izahı, planları və əmrləri', parameters: { type: 'object', properties: { employee_name: { type: 'string', description: 'Boş — istifadəçinin özü' } } } } },
  { type: 'function', function: { name: 'calc_vacation_pay', description: 'Təxmini məzuniyyət haqqı (orta aylıq / 30.4 × gün) və net', parameters: { type: 'object', properties: { start_date: { type: 'string', description: 'YYYY-MM-DD' }, leave_days: { type: 'number' } }, required: ['start_date', 'leave_days'] } } },
  { type: 'function', function: { name: 'gross_to_net', description: 'Azərbaycan 2026 qeyri-neft özəl sektor gross→net və ya net→gross', parameters: { type: 'object', properties: { gross: { type: 'number' }, net: { type: 'number' }, year: { type: 'number' } } } } },
  { type: 'function', function: { name: 'count_leave_days', description: 'Başlama tarixi və gün sayına görə bitmə tarixi, işə çıxma tarixi, aradakı bayramlar', parameters: { type: 'object', properties: { start_date: { type: 'string' }, leave_days: { type: 'number' } }, required: ['start_date', 'leave_days'] } } },
  { type: 'function', function: { name: 'holidays', description: 'İlin bayram və qeyri-iş günləri', parameters: { type: 'object', properties: { year: { type: 'number' } } } } },
  { type: 'function', function: { name: 'team_absences', description: 'Komandada verilən tarix aralığında məzuniyyətdə olanlar', parameters: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } }, required: ['from', 'to'] } } },
];

async function runTool(actor, name, args) {
  const cfg = await config(); const { map, list } = await employees();
  switch (name) {
    case 'get_balance': {
      let empId = actor.employeeId;
      if (args.employee_name) {
        const q = args.employee_name.toLowerCase();
        const e = list.find((x) => fullName(x).toLowerCase().includes(q) || `${x.firstName} ${x.lastName}`.toLowerCase().includes(q));
        if (!e) return { error: 'İşçi tapılmadı' };
        if (!canSeeEmployee(actor, e.id)) return { error: 'Bu işçinin datasına icazəniz yoxdur' };
        empId = e.id;
      }
      const { bal, coverage, data, emp } = await balanceFor(empId);
      return {
        employee: fullName(emp), hireDate: emp.hireDate, today: today(), totals: bal.totals, coverage, limitPct: cfg.settings.planCoverageLimitPct,
        workYears: bal.workYears.filter((w) => w.status !== 'future' || w.consumers.length).map((w) => ({ period: `${w.start} – ${w.end}`, status: w.status, components: w.components.map((c) => ({ type: c.type, days: c.days, source: c.source })), entitlement: w.entitlement, used: w.used, reserved: w.reserved, pending: w.pending, remaining: w.remaining, deductions: w.consumers.map((c) => ({ ref: c.ref, start: c.startDate, component: c.component, days: c.days })) })),
        requests: data.requests.filter((r) => !['cancelled', 'superseded'].includes(r.status)).map((r) => ({ start: r.startDate, end: r.endDate, days: r.leaveDays, status: r.status })),
      };
    }
    case 'calc_vacation_pay': {
      const emp = map[actor.employeeId];
      const hist = await loadAll('payrollHistory', [['employeeId', '==', emp.id]]);
      return estimateVacationPay({ history: hist, leaveStart: args.start_date, leaveDays: Number(args.leave_days), monthlyGross: emp.monthlyGross, avgDaysInMonth: cfg.settings.avgDaysInMonth, taxRules: taxRulesFor(cfg, Number(String(args.start_date).slice(0, 4))) });
    }
    case 'gross_to_net': {
      const rules = taxRulesFor(cfg, Number(args.year || today().slice(0, 4)));
      return args.net ? netToGross(Number(args.net), rules) : grossToNet(Number(args.gross), rules);
    }
    case 'count_leave_days': {
      const end = cfg.cal.endDateFor(args.start_date, Number(args.leave_days));
      return { startDate: args.start_date, startIsWorkingDay: cfg.cal.isWorkingDay(args.start_date), endDate: end, returnDate: cfg.cal.nextWorkingDay(addDays(end, 1)), excludedHolidays: cfg.cal.excludedBetween(args.start_date, end) };
    }
    case 'holidays': {
      const c = cfg.calendars[String(args.year || today().slice(0, 4))];
      return c ? { year: c.year, verified: c.verified, decreeRef: c.decreeRef, days: c.days } : { error: 'Bu il üçün təqvim yoxdur' };
    }
    case 'team_absences': {
      const me = map[actor.employeeId];
      const ids = new Set(seesAll(actor) ? list.map((e) => e.id) : [...list.filter((e) => me?.lineManagerId && e.lineManagerId === me.lineManagerId).map((e) => e.id), ...actor.subs, actor.employeeId]);
      const reqs = (await loadAll('leaveRequests')).filter((r) => ids.has(r.employeeId) && ['approved', 'confirmed', 'ordered', 'in_progress', 'manager_approval', 'hr_review'].includes(r.status) && overlaps(args.from, args.to, r.startDate, r.endDate));
      return reqs.map((r) => ({ name: fullName(map[r.employeeId]), start: r.startDate, end: r.endDate, status: r.status }));
    }
    default: return { error: 'Naməlum funksiya' };
  }
}

export async function chat(actor, body) {
  if (!verify(body.token)) throw new HttpError(401, 'Chatbot parolu tələb olunur');
  const key = process.env.GROQ_API_KEY; if (!key) throw new HttpError(500, 'GROQ_API_KEY təyin edilməyib');
  const msgs = (Array.isArray(body.messages) ? body.messages : []).slice(-16).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 3000) }));
  if (!msgs.length) throw bad('Mesaj boşdur');
  const me = actor.employee;
  const system = `Sən "NextGen Məzuniyyət" köməkçisisən — şirkətin məzuniyyət idarəetmə platformasında işləyirsən. Bu gün: ${today()}. İstifadəçi: ${fullName(me)} (rollar: ${actor.roles.join(', ')}).
Qaydalar:
- İstifadəçinin dilində cavab ver (default Azərbaycan dili). Qısa, aydın, cədvəl/siyahı ilə.
- Rəqəmləri HEÇ VAXT özün hesablama və uydurma: balans, məzuniyyət haqqı, vergi, tarixlər üçün mütləq funksiyaları çağır və nəticəni izah et.
- Məbləğlər təxminidir — "Təxmini; yekun məbləği mühasibat hesablayır" qeydini əlavə et.
- Vergi dərəcələri: 2026 gəlir vergisi 2 500 AZN-dək 3%, 2 500–8 000: 75 + 10%, 8 000+: 625 + 14% (qeyri-neft özəl sektor). Sosial ödənişlər konfiqurasiyadandır.
- Balansın izahında: iş ili işə qəbul tarixindən başlayır; əsas (21+) + staj (5–10 il +2, 10–15 +4, 15+ +6) + sosial/digər əlavələr; silinmə ən köhnə iş ilindən, əvvəl əsas sonra əlavə.
- Qanun: hissələrdən biri ən azı 14 gün olmalıdır; məzuniyyət qeyri-iş günündən başlamır; balans mənfiyə düşmür; bayram günləri məzuniyyət günlərinə daxil edilmir.
- Başqa işçilərin datasını yalnız funksiya qaytarırsa göstər. Hüquqi məsləhət vermə — HR-a yönləndir.`;
  const messages = [{ role: 'system', content: system }, ...msgs];
  let lastErr = null;
  for (const model of MODELS) {
    try {
      for (let step = 0; step < 5; step++) {
        const r = await fetch(GROQ, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ model, messages, tools: TOOLS, tool_choice: 'auto', temperature: 0.2, max_tokens: 1500 }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || `Groq ${r.status}`);
        const m = j.choices[0].message;
        if (m.tool_calls && m.tool_calls.length) {
          messages.push({ role: 'assistant', content: m.content || '', tool_calls: m.tool_calls });
          for (const tc of m.tool_calls) {
            let args = {}; try { args = JSON.parse(tc.function.arguments || '{}'); } catch (e) { /* */ }
            let result; try { result = await runTool(actor, tc.function.name, args); } catch (e) { result = { error: e.message }; }
            messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result).slice(0, 12000) });
          }
          continue;
        }
        return { reply: m.content || '', model };
      }
      return { reply: 'Cavab hazırlana bilmədi, sualı sadələşdirin.', model };
    } catch (e) { lastErr = e; }
  }
  throw new HttpError(502, 'AI xidməti əlçatmazdır: ' + (lastErr?.message || ''));
}
