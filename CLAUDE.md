# CLAUDE.md — Vacation Scheduler

Bu repo `SPEC.md`-də təsvir olunan məzuniyyət idarəetmə platformasıdır. Hər dəyişiklikdən əvvəl SPEC.md-yə və aşağıdakı qaydalara bax.

## Arxitektura (SPEC-dən fərqlər qeyd olunub)
- **Frontend:** build yoxdur. `index.html` + `js/` (Vue 3 global build CDN-dən, ES modules), hash routing (`#/me`, `#/request/:id` …). Ekranlar `js/views/*.js`, ümumi komponentlər `js/components.js`, sessiya/format/i18n `js/store.js`.
- **Auth:** Firebase Authentication (email/parol), `js/auth.js`. Web config `js/firebase-config.js` (gizli deyil).
- **Bütün data yalnız server API vasitəsilədir** (`/api/*` → `api/router.js` → `server/routes.js`, firebase-admin). Firestore qaydaları brauzer üçün tam bağlıdır (`firestore.rules`). RBAC serverdə yoxlanılır. Rollar `users/{uid}.roles`-da saxlanılır (custom claims yox); `line_manager` rolu tabeliyində işçi olduqda avtomatik verilir.
- **Vercel:** bütün API tək funksiyadır (Hobby planının funksiya limiti üçün) — `vercel.json` rewrite `/api/:path*` → `/api/router?__path=…`. Cron: `/api/cron/daily` hər gün 03:00 UTC.
- **`shared/`** — saf funksiyalar (təqvim, balans, qaydalar BR-xx, workflow, vergi, məzuniyyət haqqı). Həm brauzer, həm server eyni faylı import edir: Node/brauzer-spesifik API istifadə etmə.

## Komandalar
```bash
npm install
npm test                       # shared/ unit testləri
npm run dev                    # lokal server: http://localhost:3000 (env: FIREBASE_SERVICE_ACCOUNT və s., bax .env.example)
npm run seed -- --reset        # nümunə data + demo hesablar (*@vacation.demo / Demo2026!)
npm run rules                  # firestore.rules faylını yüklə
```

## Qaydalar
- Secret-ləri (service account, Groq açarı, parollar) **heç vaxt** repoya yazma — yalnız Vercel env.
- Hüquqi rəqəmlər kodda sabit deyil: `settings/vacation`, `calendar/{il}`, `taxRules/{il}`, `positions` kolleksiyalarından gəlir.
- Yeni biznes qaydası → `shared/rules.js` + `tests/shared.test.mjs`-ə test.
- UI mətnləri Azərbaycan dilindədir (əsas dil).
- Dəyişikliklərdən sonra `npm test` işlət; `main`-ə push Vercel-də avtomatik deploy edir.
