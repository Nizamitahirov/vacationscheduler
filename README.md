# Vacation Scheduler — Məzuniyyətlərin idarə edilməsi

Məzuniyyətin tam dövrünü — **balans → illik plan → HR yoxlaması → Line Manager təsdiqi → xatırlatma → avtomatik əmr (5 gün əvvəl) → imza → ödəniş → icra/izləmə** — bir platformada idarə edən veb tətbiq. Tam spesifikasiya: [`SPEC.md`](SPEC.md). Claude Code üçün qeydlər: [`CLAUDE.md`](CLAUDE.md).

**Stek:** statik frontend (Vue 3 CDN, build yoxdur) · Firebase Authentication + Firestore · Vercel serverless API (`firebase-admin`) + Vercel Cron · Groq (AI chatbot).

## Funksiyalar
- **Şəxsi kabinet:** bu günə olan / cari / il sonu balansı, iş illəri üzrə balans, plan faizi (limit, məs. 75%), ərizələr, əmrlər, qrafik.
- **"Balansım necə formalaşır?"** — hər iş ili üçün əsas + staj + sosial/kollektiv əlavələr, hər silinmənin əmri və növü (əsas/əlavə).
- **İllik plan** (təqvim, bayramlar, komanda nöqtələri) və **komanda təqvimi** (Gantt + heatmap + toqquşmalar).
- **Ərizə** canlı önizləmə ilə: bitmə və işə çıxma tarixi, sayılmayan bayramlar, FIFO silinmə, təxmini məzuniyyət haqqı, bütün qaydalar (BR-01 14 günlük hissə, BR-02 qeyri-iş günü, BR-03 mənfi balans, BR-08 toqquşma və s.).
- **Ödəniş variantı:** məzuniyyətdən əvvəl və ya ay sonu maaşla (razılıq imzası ilə).
- **Təsdiq zənciri:** Əməkdaş → HR → Line Manager (son), qaytarma/rədd şərhlə, delegasiya, öz ərizəsini təsdiq etmək qadağası.
- **Avtomatik əmrləşdirmə** (başlamadan 5 gün əvvəl, qeyri-iş gününə düşərsə əvvəlki iş günü), əmrdə iş ili və əsas/əlavə bölgüsü, **canvas imza**, çap/PDF, ödəniş qeydi, ləğv əmri.
- **Artıq verilmiş əmrlərin uçotu** + Excel import (önizləmə və sətir-sətir yoxlama).
- **Bildirişlər:** kampaniya, plan faizi xatırlatması, "vaxtı çatıb — sən çıxmalısan" (T−14, T−7), eskalasiya, toqquşma, əmr, ödəniş, köhnə qalıq.
- **Kalkulyatorlar:** təxmini məzuniyyət haqqı (orta aylıq / 30.4) və **Gross ↔ Net 2026**.
- **NextGen AI chatbot** (Groq, parolla qorunur): balans izahı, hesablamalar (funksiyalarla, rəqəm uydurmur), bayramlar, komanda.
- **İstehsalat təqvimi 2026/2027** (HR Admin redaktə edir), **Org struktur**, **Əməkdaşlar** (giriş hesabı və rollar), **Ayarlar**, **Audit log**, Excel export.

## Rollar
| Rol | Nə görür / edir |
|---|---|
| Əməkdaş | Öz balansı, planları, ərizələri, əmrləri; komandasının məzuniyyət tarixləri |
| Line Manager (avtomatik) | Tabeliyindəkilər; **son təsdiq** |
| HR mütəxəssisi | Hamı; HR yoxlaması, balans düzəlişi, əmrlər, import, əməkdaş əlavə etmə |
| HR Admin | Hər şey + ayarlar, təqvim, vergi qaydaları, kampaniyalar, rollar |
| Mühasibat | Əmrlər, ödəniş qeydi, maaş tarixçəsi importu |
| Rəhbərlik / Auditor | Yalnız oxu, dashboard, audit |

## Deploy (Vercel)
1. Vercel layihəsi bu GitHub reposuna qoşulur (Framework preset: **Other**, build command boş). `main`-ə hər push avtomatik deploy edir.
2. **Vercel → Settings → Environment Variables** (Production + Preview) — bax [`.env.example`](.env.example):
   - `FIREBASE_SERVICE_ACCOUNT` — service account JSON faylının **tam mətni**
   - `GROQ_API_KEY` — Groq açarı
   - `CHATBOT_PASSWORD` — chatbot parolu
   - `CHATBOT_TOKEN_SECRET`, `CRON_SECRET` — təsadüfi uzun sətirlər (məs. `openssl rand -hex 32`)
3. Env dəyişənlərindən sonra **Redeploy**.

## Firebase
- Layihə: `vacationscheduluer`. Authentication → Email/Password aktivdir. Firestore (eur3) yaradılıb.
- Firestore qaydaları brauzerdən birbaşa girişi bağlayır (`firestore.rules`). Yükləmək üçün service account-a icazə lazımdırsa, **Google Cloud Shell**-də: `bash scripts/cloudshell-setup.sh`, sonra `npm run rules`.
- Nümunə data: `GOOGLE_APPLICATION_CREDENTIALS=/path/sa.json npm run seed -- --reset` — 20 işçi, 6 bölmə, keçmiş əmrlər, 2027 planlaşdırma kampaniyası, maaş tarixçəsi.

### Demo hesablar (parol: `Demo2026!` — real istifadədən əvvəl dəyişin və ya silin)
| E-poçt | Rol |
|---|---|
| `hradmin@vacation.demo` | HR Admin (Leyla Hüseynova) |
| `hr@vacation.demo` | HR mütəxəssisi |
| `payroll@vacation.demo` | Mühasibat |
| `director@vacation.demo` | Rəhbərlik / Auditor |
| `devlead@vacation.demo`, `opslead@vacation.demo`, `ithead@vacation.demo`, `finhead@vacation.demo` | Line Manager |
| `aysel@`, `orxan@`, `gunel@`, `farid@`, `murad@`, `zaur@`, `lale@`, `emin@`, `ulviyye@`, `samad@`, `aynur@`, `narmin@vacation.demo` | Əməkdaş |

## Lokal inkişaf
```bash
npm install
npm test
FIREBASE_SERVICE_ACCOUNT="$(cat sa.json)" CHATBOT_PASSWORD=2026 CHATBOT_TOKEN_SECRET=dev GROQ_API_KEY=... CRON_SECRET=dev npm run dev
```
`http://localhost:3000` açın.

## Fayl strukturu
```
index.html, css/styles.css
js/app.js (router, layout) · auth.js · api.js · store.js · components.js · chatbot.js · views/*.js
shared/   dates, calendar, balance, rules (BR-xx), workflow, tax, pay — brauzer + server
server/   lib (firebase-admin), domain, routes, cron, chat, dev.mjs
api/router.js  — tək Vercel funksiyası
scripts/  seed.mjs, deploy-rules.mjs, cloudshell-setup.sh
tests/    shared.test.mjs
```

## Hüquqi qeyd
Gün sayları, bayramlar və vergi dərəcələri konfiqurasiya kimi saxlanılır və **HR/mühasibat tərəfindən yoxlanmalıdır** (SPEC.md §3, §10, §11, §23). 2026 gəlir vergisi dərəcələri Vergi Məcəlləsinə uyğundur; sosial sığorta dərəcələri və 2027 dini bayram tarixləri təxminidir.
