# SPEC.md — Vacation Management (Məzuniyyətlərin İdarə Edilməsi) Modulu

> **Claude Code üçün qeyd.** Bu sənəd məzuniyyət modulunun tam spesifikasiyasıdır. Kodu bu sənədə uyğun yaz. Modul mövcud repoya (Onboarding platforması, bax [`SPEC-2.md`](SPEC-2.md)) **yeni modul kimi** əlavə edilir və onun stekini, dizaynını, `db.js` data qatını, `i18n.js`, `signature.js` və NextGen chatbotunu təkrar istifadə edir.
>
> - Frontend: build yoxdur (HTML + ES modules + Vue 3 CDN + Firebase v10 CDN).
> - Server: Vercel serverless funksiyaları (`api/`), `firebase-admin` ilə. Bunun üçün kökdə `package.json` yalnız **server asılılıqları** üçün olur; frontend build addımı əlavə edilmir.
> - Biznes qaydalarının hamısı **həm klientdə (UX üçün), həm serverdə (həqiqət mənbəyi)** yoxlanılır. Klient yoxlamasına güvənmə.
> - Mərhələlər: **P0 → P1 → P2** (bax §22). P0 bitmədən P1-ə keçmə.
> - Hüquqi rəqəmlər (gün sayları, vergi dərəcələri, bayramlar) **kodda sabit yazılmır**, `settings` / `taxRules` / `calendar` kolleksiyalarından oxunur (admin dəyişə bilsin).
> - `⚠️ Yoxlanmalı` işarəsi olan maddələr hüquqşünas/HR ilə təsdiq tələb edir; kodda konfiqurasiya kimi saxla.

---

## Mündəricat

1. Problem və məqsəd
2. Əhatə dairəsi
3. Hüquqi əsas (Əmək Məcəlləsi)
4. Rollar və RBAC
5. Məzuniyyətin tam həyat dövrü (full cycle)
6. Funksional tələblər
7. Biznes qaydaları (BR)
8. Balans məntiqi (iş ili üzrə)
9. Məzuniyyət haqqının hesablanması (Estimated)
10. Gross → Net 2026 kalkulyatoru
11. İstehsalat təqvimi 2026
12. Əmrlər (əmrləşdirmə) və əmrlərin uçotu
13. Bildirişlər
14. AI Chatbot (NextGen — Məzuniyyət)
15. Ekranlar
16. Data modeli (Firestore)
17. Server API və planlaşdırılmış işlər (cron)
18. Təhlükəsizlik (Auth, Firestore Rules, secrets)
19. Texnologiya, fayl strukturu, deploy
20. Nümunə data (seed)
21. Qəbul meyarları
22. Mərhələlər (P0/P1/P2)
23. Açıq suallar

---

## 1. Problem və məqsəd

### Problem
**Cari platforma ilə məzuniyyət prosesini idarə etmək mümkün deyil.** Konkret olaraq:
- İllik məzuniyyət planı Excel-də tutulur; kimin nə vaxt çıxacağı, komandada toqquşmalar görünmür.
- Əməkdaş balansının necə formalaşdığını (əsas, əlavə, staj, iş ili) başa düşmür, HR-a təkrar-təkrar sual verir.
- Əmrlər əl ilə hazırlanır, gecikir; əmrdə hansı iş ilindən və hansı növdən (əsas/əlavə) silindiyi qeyd olunmur.
- Plan tarixi gəldikdə əməkdaş və menecer xəbərdar edilmir — plan icra olunmur.
- Məzuniyyət haqqının nə qədər olacağı əvvəlcədən bilinmir.
- Balans mənfiyə düşür, qanuni tələblər (14 günlük hissə, iş ili) pozulur.

### Məqsəd
Məzuniyyətin **planlamadan ödənişə və arxivə qədər tam dövrünü** bir platformada idarə etmək:
`Balans → İllik plan → Təsdiq → Xatırlatma → Ərizə → Əmr (avtomatik, 5 gün əvvəl) → İmza → Ödəniş → İcra/izləmə → Arxiv`.

### Uğur göstəriciləri
- İllik planı limitə (məs. 75%) çatdırmış əməkdaşların payı ≥ 95%.
- Əmrlərin 100%-i başlama tarixindən ən azı 5 gün əvvəl yaranır.
- Mənfi balans halları: 0.
- "Balansım niyə belədir?" tipli HR müraciətlərinin azalması.

---

## 2. Əhatə dairəsi

### Daxildir
- Hər bir əməkdaşın **şəxsi kabineti** (balans, planlar, ərizələr, əmrlər, hesablamalar, bildirişlər).
- **İstehsalat təqvimi 2026** (Azərbaycan), admin tərəfindən redaktə olunan; sonrakı illər üçün eyni struktur.
- **Vacation Scheduler** — illik plan, komanda təqvimi (Gantt / heatmap), toqquşma yoxlaması.
- **Org / Team structure** — şöbə, komanda, line manager iyerarxiyası.
- **Artıq verilmiş əmrlərin uçotu** — keçmiş əmrlərin importu və reyestri.
- Avtomatik **əmrləşdirmə**, **əl ilə imza paneli** (canvas), PDF çap.
- **Estimated Vacation Pay** və **Gross→Net 2026** kalkulyatorları.
- **AI Chatbot** (Groq) — balans, plan, hesablama sualları; parol: bax §14.
- **Bildirişlər** (in-app, P1-də e-poçt).
- **Excel export** (mövcud `export.js` ilə).

### Daxil deyil (gələcək)
- Mühasibat sistemi (1C və s.) ilə avtomatik inteqrasiya — yalnız export.
- Xəstəlik vərəqələri, ezamiyyət, ödənişsiz məzuniyyətin tam idarəsi (yalnız növ kimi qeydə alınır, P2).
- ASAN İmza / elektron imza inteqrasiyası (P2; MVP-də canvas imza).

---

## 3. Hüquqi əsas (Əmək Məcəlləsi)

Mənbə: Azərbaycan Respublikasının Əmək Məcəlləsi — https://e-qanun.az/framework/46943

Sistem aşağıdakı prinsipləri tətbiq edir. Gün sayları `settings` / `leaveTypes` kolleksiyasından oxunur.

| # | Prinsip | Sistemdə tətbiqi |
|---|---|---|
| L1 | Əmək məzuniyyəti **iş ili** üzrə verilir (işə qəbul tarixindən hesablanan 12 ay), təqvim ili üzrə yox. | Balans `workYears` üzrə saxlanılır (§8). |
| L2 | Əsas məzuniyyət **ən azı 21 təqvim günü**; bəzi vəzifə/kateqoriyalar üçün uzadılmış (məs. 30, 42, 56 gün). | `positions.baseLeaveDays` (default 21). |
| L3 | **Staja görə əlavə məzuniyyət**: 5–10 il → +2, 10–15 il → +4, 15+ il → +6 gün. | `settings.seniorityRules`, avtomatik hesablanır. |
| L4 | **Sosial əlavə məzuniyyət** (məs. 14 yaşınadək 2 uşağı olan qadın +2, 3+ uşaq və ya əlil uşaq +5 və s.) və kollektiv müqavilə ilə əlavələr. | `employees.extraLeaveGrants[]`, HR daxil edir. ⚠️ Yoxlanmalı. |
| L5 | Məzuniyyət müddəti **təqvim günləri** ilə hesablanır; məzuniyyət dövrünə düşən **bayram və qeyri-iş günləri məzuniyyət günlərinə daxil edilmir** (müddət uzanır). | `calendar` əsasında hesablanır (§11, BR-07). |
| L6 | Məzuniyyət **hissələrə bölünə bilər**, lakin hissələrdən **biri 2 təqvim həftəsindən (14 gün) az olmamalıdır**. | BR-01. |
| L7 | İşə qəbuldan sonra ilk iş ili üçün məzuniyyət adətən **6 ay** işlədikdən sonra verilir (istisnalar var). | BR-10, konfiqurasiya. ⚠️ Yoxlanmalı. |
| L8 | Məzuniyyət **cədvəli** işəgötürən tərəfindən təqvim ili üçün təsdiq edilir. | İllik plan kampaniyası (§6.3). |
| L9 | Məzuniyyət haqqı **orta aylıq əmək haqqı** əsasında (son 12 ay) hesablanır; günlük orta = aylıq orta / **30,4**. | §9. |
| L10 | Məzuniyyət haqqı **məzuniyyət başlanmazdan əvvəl** ödənilməlidir. | Default ödəniş variantı = "məzuniyyətə çıxdığı gün/öncə". "Ay sonu maaşla" variantı yalnız əməkdaşın yazılı razılığı ilə. ⚠️ Yoxlanmalı (§6.6). |

> Claude Code: maddə nömrələrini koda yazma; `leaveTypes[].legalRef` sahəsində mətn kimi saxla, HR redaktə etsin.

---

## 4. Rollar və RBAC

MVP-də **Firebase Authentication** (Email/Password + istəyə bağlı Google) **mütləqdir** — onboarding modulundakı "Rol seç" menyusu burada yalnız `?demo=1` rejimində qalır.
Rollar Firebase **custom claims** ilə saxlanılır: `{ roles: ['employee','line_manager'], orgUnitIds: [...] }`. Bir istifadəçinin bir neçə rolu ola bilər (hər menecer həm də əməkdaşdır).

| Rol | Kod | Görmə sahəsi (scope) | Əsas səlahiyyətlər |
|---|---|---|---|
| Əməkdaş | `employee` | Yalnız özü + öz komandasının məzuniyyət **tarixləri** (ad, tarix; səbəb/məbləğ yox) | Plan yaratmaq, ərizə vermək, imzalamaq, öz hesablamalarına baxmaq |
| Line Manager | `line_manager` | Birbaşa və dolayı tabeliyindəkilər | Planları/ərizələri **son təsdiq**, rədd, dəyişiklik tələbi; komanda təqvimi |
| HR Specialist (icra) | `hr` | Təyin olunmuş org vahidləri | Balans düzəlişləri, əlavə günlər, plan yoxlaması, əmr hazırlığı/qeydiyyatı, köhnə əmrlərin importu |
| HR Admin | `hr_admin` | Bütün şirkət | Hər şey + ayarlar, təqvim, vergi qaydaları, rolların təyini |
| Mühasibat / Payroll | `payroll` | Bütün şirkət (yalnız ödəniş sahələri) | Əmrləri görmək, ödənişi "ödənildi" qeyd etmək, export |
| Rəhbərlik / Auditor | `viewer` | Bütün şirkət, yalnız oxu | Dashboard, izləmə, hesabatlar |
| Sistem admin | `sys_admin` | Texniki | İstifadəçi yaratma, claims, inteqrasiyalar |

### Səlahiyyət matrisi (P0)

| Əməliyyat | employee | line_manager | hr | hr_admin | payroll | viewer |
|---|---|---|---|---|---|---|
| Öz balansına baxmaq | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Başqasının balansı | ❌ | tabeliyi | scope | ✅ | ✅ | ✅ |
| Plan yaratmaq / redaktə (öz) | ✅ (draft/returned) | ✅ | ✅ (adından) | ✅ | ❌ | ❌ |
| Planı təsdiq (yoxlama) | ❌ | ❌ | ✅ (HR yoxlaması) | ✅ | ❌ | ❌ |
| Planı **son təsdiq** | ❌ | ✅ | ❌ | ✅ (əvəzedici) | ❌ | ❌ |
| Komanda toqquşmalarını görmək | ✅ (yalnız tarix) | ✅ | ✅ | ✅ | ❌ | ✅ |
| Balans düzəlişi | ❌ | ❌ | ✅ (səbəb məcburi) | ✅ | ❌ | ❌ |
| Əmr yaratmaq / ləğv | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Əmri imzalamaq | ✅ (tanış oldum) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Ödənişi qeyd etmək | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ |
| Ayarlar / təqvim / vergi | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Audit log | ❌ | ❌ | scope | ✅ | ❌ | ✅ |

Qaydalar:
- Heç kim **öz** ərizəsini təsdiq edə bilməz. Line manager-in öz məzuniyyətini **onun** line manager-i təsdiq edir; yuxarı yoxdursa `hr_admin`.
- Menecer məzuniyyətdə olduqda təsdiq **əvəzedici (delegate)** şəxsə keçir (`users.delegateId`, tarix aralığı ilə).
- RBAC həm UI-də (menyu/düymələr), həm Firestore Rules-da, həm də `api/` funksiyalarında tətbiq edilir (§18).

---

## 5. Məzuniyyətin tam həyat dövrü (Full Vacation Management Cycle)

```
[Balans formalaşır]──►[İllik plan (draft)]──►[Toqquşma + qayda yoxlaması]──►[HR yoxlaması]──►[Line Manager son təsdiq]
                                                                                                   │
        ┌──────────────────────────────────────────────────────────────────────────────────────────┘
        ▼
[Plan təsdiqləndi] ──(T−N gün xatırlatma: "Sən çıxmalısan")──►[Əməkdaş təsdiqləyir / köçürmə istəyir]
        │                                                              │
        ▼                                                              ▼ (yeni tarix → yenidən təsdiq dövrü)
[T−5 gün: Əmr avtomatik yaranır] ──►[Əmr imzası (HR + Rəhbər + Əməkdaş "tanış oldum")]──►[Ödəniş: çıxış günü / ay sonu]
        ▼
[Məzuniyyətdə] ──►[Bitdi: balansdan silindi (iş ili, əsas/əlavə)] ──►[Arxiv / Hesabat]
    │
    └─ İstisnalar: geri çağırma (P1), uzatma (xəstəlik, P2), ləğv (əmr ləğvi əmri)
```

### Statuslar

**Plan / ərizə (`leaveRequests.status`):**
| Status | Kim keçirir | Təsvir |
|---|---|---|
| `draft` | əməkdaş | Qaralama, balansdan "planlaşdırılmış" kimi sayılmır |
| `submitted` | əməkdaş | Göndərildi; yoxlama gözləyir |
| `hr_review` | sistem | HR yoxlayır (qanun, balans, toqquşma) |
| `returned` | HR / LM | Düzəliş üçün geri qaytarıldı (şərh məcburi) |
| `manager_approval` | HR | Line manager-in son təsdiqini gözləyir |
| `approved` | LM | Təsdiqləndi — plan qüvvədədir |
| `rejected` | HR / LM | Rədd (səbəb məcburi) |
| `confirmed` | əməkdaş | Xatırlatmadan sonra "çıxıram" təsdiqi |
| `reschedule_requested` | əməkdaş | Tarix dəyişikliyi istənildi → yeni ərizə yaranır, köhnəsi `superseded` |
| `ordered` | sistem/HR | Əmr yaradıldı |
| `in_progress` | sistem | Məzuniyyətdədir (start ≤ bu gün ≤ end) |
| `completed` | sistem | Bitdi, balansdan silindi |
| `cancelled` / `superseded` | əməkdaş/HR | Ləğv / əvəz edildi |

İcazə verilən keçidlər `js/vacation/workflow.js`-də **vahid state machine** kimi yazılır və server tərəfindən də eyni fayl (`shared/`) ilə yoxlanılır.

**Təsdiq zənciri (default):** `Əməkdaş → HR yoxlaması → Line Manager (son)`. Zəncir `settings.approvalChain` ilə konfiqurasiya olunur (məs. HR addımını söndürmək), lakin **line manager həmişə sonuncudur**.

---

## 6. Funksional tələblər

### 6.1 Şəxsi kabinet (P0) — `#/vac/me`
Hər əməkdaşın öz səhifəsi:
- **Balans kartları (3 göstərici):**
  - **Bu günə olan balans** (Balance due today) — bu günə qədər **qazanılmış** (pro-rata) günlər − istifadə edilmiş.
  - **Cari balans** (Current balance) — açıq iş illərinin tam hüququ − istifadə edilmiş (təsdiqlənmiş planlar çıxılmadan).
  - **İl sonu balansı** (Year-end balance) — cari iş ilinin sonunda gözlənilən qalıq = cari balans − təsdiqlənmiş/planlaşdırılmış günlər.
- **İş illəri cədvəli** (Balance by work year): hər iş ili üçün sətir — dövr, əsas, staj əlavəsi, sosial əlavə, digər, cəmi hüquq, istifadə, planlı, qalıq, status (açıq/bağlı).
- **"Balansım necə formalaşır?"** — addım-addım izah paneli (§8.5): hər rəqəmin mənbəyi, formul və hüquqi əsas, sadə dildə.
- **Plan faizi** — "Siz balansınızın **62%**-ni planlaşdırmısınız. Limit: **75%**." proqres zolağı; limit altında qırmızı/narıncı, üstündə yaşıl.
- **Planlarım / Ərizələrim** — status, tarixlər, günlər, təsdiq tarixçəsi (kim, nə vaxt, şərh).
- **Əmrlərim** — nömrə, tarix, PDF, hansı iş ilindən / əsas-əlavə bölgüsü, imza statusu.
- **Təxmini məzuniyyət haqqı** (§9) və **Gross→Net** (§10).
- **Bildirişlər** siyahısı.

### 6.2 Org / Team structure (P0) — `#/vac/org`
- `orgUnits` ağacı: Şirkət → Departament → Şöbə → Komanda. Hər vahidin rəhbəri (`headUserId`).
- Hər əməkdaşın `lineManagerId`-si (birbaşa rəhbəri). Org ağacı vizual (genişlənən ağac) + siyahı.
- HR Admin vahid əlavə edir/köçürür; Excel-dən import (P1).
- **Komanda** = eyni `lineManagerId`-yə və ya eyni `orgUnitId`-yə malik əməkdaşlar (`settings.teamDefinition`: `lineManager` | `orgUnit`).

### 6.3 Vacation Scheduler — illik plan (P0) — `#/vac/scheduler`
- **Plan kampaniyası:** HR Admin növbəti təqvim ili üçün kampaniya açır (`planningCampaigns`: il, başlama/bitmə tarixi, limit %, minimum 14 günlük hissə tələbi). Kampaniya açılanda hər kəsə bildiriş gedir.
- Əməkdaş təqvimdə tarix aralığı seçir (bir neçə hissə ola bilər). Hər seçimdə dərhal göstərilir:
  - neçə **məzuniyyət günü** (bayramlar çıxılmaqla) və **faktiki təqvim aralığı**;
  - **işə çıxma tarixi** (növbəti iş günü);
  - hansı **iş ilindən** silinəcəyi (FIFO önizləmə);
  - qayda pozuntuları (BR-01…BR-12) — qırmızı xəta (bloklayır) və ya sarı xəbərdarlıq (bloklamır);
  - **komanda toqquşmaları** (BR-08).
- Plan bütövlükdə göndərilir (`submitted`); hər hissə ayrıca `leaveRequests` sənədidir, lakin `planId` ilə qruplaşır.
- **Plan faizi** = planlaşdırılmış günlər / planlaşdırma bazası × 100 (§8.4). Limit altında göndərmək olar, lakin xəbərdarlıq + müntəzəm xatırlatma (BR-09).

### 6.4 Komanda təqvimi və toqquşmalar (P0) — `#/vac/team`
- **Gantt görünüşü:** sətir = əməkdaş, sütun = gün; rənglər: təsdiqlənmiş (yaşıl), gözləyən (sarı), draft (boz, yalnız sahibinə), bayram (açıq qırmızı fon), həftəsonu (boz fon).
- **Heatmap:** komandada gün üzrə eyni vaxtda məzuniyyətdə olanların sayı / faizi.
- **Toqquşma paneli:** seçilmiş aralıqda kim artıq məzuniyyətdədir (ad + tarix). Əməkdaş **yalnız tarixləri və adları** görür.
- Filtrlər: org vahidi, ay, status. Ay / rüb / il görünüşü.

### 6.5 Xatırlatma: "Vaxtı çatıb, sən çıxmalısan" (P0)
- Təsdiqlənmiş planın başlamasına `settings.reminderDaysBefore` (default **14** və **7**) gün qalmış əməkdaşa və LM-ə bildiriş.
- Əməkdaş bildirişdə 2 seçim edir: **"Təsdiq edirəm, çıxıram"** (`confirmed`) və ya **"Tarixi dəyişmək istəyirəm"** (yeni ərizə, təsdiq dövrü yenidən).
- T−6 günə qədər cavab yoxdursa — HR və LM-ə eskalasiya bildirişi; T−5-də əmr **yenə də** avtomatik yaranır (plan təsdiqli olduğu üçün), `settings.requireConfirmationForOrder = true` olarsa isə əmr `pending_confirmation` statusunda yaranır və HR qərar verir.

### 6.6 Ödəniş variantı seçimi (P0)
Ərizədə/planda əməkdaş seçir (`payoutOption`):
- `before_leave` — **məzuniyyətə çıxdığı gündən əvvəl** (default, qanuni tələb).
- `with_salary` — **ay sonu maaşla birlikdə**. Seçiləndə əməkdaşdan razılıq checkbox-u + imza tələb olunur: "Məzuniyyət haqqının ay sonu əmək haqqı ilə birlikdə ödənilməsinə razıyam." ⚠️ Yoxlanmalı (L10).
Seçim əmrdə və payroll export-da göstərilir. Payroll əmr üzrə `paidAt` qeyd edir.

### 6.7 Ad-hoc ərizə (plandan kənar) (P0)
Plana daxil olmayan məzuniyyət üçün eyni forma; eyni qaydalar və təsdiq zənciri. Başlama tarixi əmrin 5 gün əvvəl yaranması üçün **ən tezi T+5 iş günü** olmalıdır (`settings.minLeadDays`), əks halda HR təsdiqi ilə istisna (`urgent=true`).

### 6.8 İcra və izləmə (P0) — `#/vac/tracking` (HR, LM, viewer)
- Bütün planların və ərizələrin cədvəli: əməkdaş, org, tarixlər, günlər, status, əmr №, ödəniş statusu.
- **Dashboard göstəriciləri:** plan faizi limitdən aşağı olanlar; təsdiq gözləyənlər (yaş/gün ilə); bu ay/növbəti ay məzuniyyətdə olanlar; əmri gecikən; ödənişi gözləyən; balansı yanmaq riski olan (köhnə iş illərində qalıq); mənfi balans riski (0 olmalı).
- Filtr, axtarış, Excel export.

### 6.9 İmza paneli — əl ilə (P0)
- Mövcud `js/signature.js` canvas komponenti. İmza PNG (dataURL) kimi `signatures` kolleksiyasında saxlanılır: kim, nə vaxt, hansı sənəd, sənədin hash-i (SHA-256, `crypto.subtle`).
- İmza tələb edən yerlər: ərizə (əməkdaş), `with_salary` razılığı (əməkdaş), əmr (HR / səlahiyyətli rəhbər; əməkdaş "tanış oldum").
- İmzadan sonra sənəd **kilidlənir**; dəyişiklik yalnız yeni versiya/ləğv əmri ilə.

### 6.10 Chart / Schedule (P0)
- Şəxsi kabinetdə: 12 aylıq zolaq (plan + istifadə), balansın iş ili üzrə sütun diaqramı.
- Dashboard-da: aylar üzrə məzuniyyət günləri (stacked bar), plan faizi paylanması (histogram), komanda heatmap.
- Kitabxana: **Chart.js (CDN)**. Rənglər mövcud dizayn dəyişənlərindən.

---

## 7. Biznes qaydaları (BR)

Hər qaydanın kodu xəta mesajında və auditdə göstərilir. **E** = bloklayan xəta, **W** = xəbərdarlıq.

| Kod | Qayda | Növ |
|---|---|---|
| **BR-01** | Hər **iş ili** üzrə planlaşdırılan/istifadə edilən məzuniyyət hissələrindən **ən azı biri ≥ 14 təqvim günü** olmalıdır. Plan göndərilərkən: əgər iş ilinin qalan hüququ ≥ 14-dürsə və heç bir hissə 14 deyilsə → xəta. Qalıq < 14 olarsa qayda tətbiq olunmur (artıq 14+ hissə istifadə olunubsa da). | E |
| **BR-02** | Məzuniyyət **qeyri-iş günündən başlaya bilməz** (həftəsonu, bayram, köçürülmüş istirahət günü). `calendar`-a görə yoxlanılır. Növbəli iş qrafiki olanlar üçün öz qrafiki (P2). | E |
| **BR-03** | **Balans mənfiyə düşə bilməz.** `istifadə edilən + təsdiqlənmiş + göndərilmiş ≤ mövcud hüquq` (§8.3). Gələcək (hələ başlamamış) iş ilinin hüququ istifadə edilə bilməz. | E |
| **BR-04** | Tarix aralıqları **öz digər ərizələri ilə üst-üstə düşə bilməz**. | E |
| **BR-05** | Bitmə tarixi ≥ başlama tarixi; minimum 1 məzuniyyət günü. | E |
| **BR-06** | Hər silinmə **konkret iş ilinə və növə** (əsas / əlavə növləri) bağlanır. Default sıra: ən köhnə açıq iş ili → əvvəl əsas, sonra əlavə (`settings.deductionOrder`). | — |
| **BR-07** | Məzuniyyət günləri **təqvim günləri** ilə sayılır; aralığa düşən **bayram/qeyri-iş (bayram səbəbli) günləri** sayılmır və bitmə tarixi bir o qədər uzanır. Adi həftəsonları (şənbə/bazar) **sayılır**. ⚠️ Yoxlanmalı (§11.3). | — |
| **BR-08** | **Toqquşma:** eyni komandada eyni gündə məzuniyyətdə olanların sayı `settings.maxConcurrentPct` (default 30%) və ya `maxConcurrentCount`-u keçərsə → xəbərdarlıq əməkdaşa, LM-ə və HR-a. `criticalPairs` (bir-birini əvəz edən şəxslər) eyni vaxta düşərsə → güclü xəbərdarlıq. LM yenə də təsdiq edə bilər (şərh məcburi). | W |
| **BR-09** | **Plan limiti:** `settings.planCoverageLimitPct` (məs. 75%) tətbiq edilirsə, əməkdaş planlaşdırma bazasının ən azı bu faizini planlaşdırmalıdır. Limitə çatana qədər hər `settings.coverageReminderEveryDays` (default 7) gündən bir bildiriş; kampaniya bitməsinə 3 gün qalmış LM-ə də. | W |
| **BR-10** | İlk iş ilində məzuniyyət `settings.firstLeaveAfterMonths` (default 6) aydan tez başlaya bilməz — istisna kateqoriyalar üçün HR override (səbəb məcburi). | E (override-lı) |
| **BR-11** | Ərizənin başlama tarixi ən tezi `bu gün + minLeadDays` (default 5 iş günü) — əmrin vaxtında yaranması üçün. HR `urgent` istisna verə bilər. | E (override-lı) |
| **BR-12** | Təsdiqlənmiş/əmrləşmiş məzuniyyətin dəyişdirilməsi yalnız **yeni ərizə** ilə (`reschedule`); əmrləşmişsə, əvvəlki əmr **ləğv əmri** ilə ləğv olunur. | — |
| **BR-13** | Heç kim öz ərizəsini təsdiqləyə bilməz; LM yoxdursa/özüdürsə zəncir yuxarı qalxır. | E |
| **BR-14** | Balans düzəlişləri yalnız `hr`/`hr_admin` tərəfindən, **səbəb və sənəd istinadı** ilə; audit log-a yazılır. | E |
| **BR-15** | İş ili bağlandıqdan sonra istifadə olunmamış qalıq **köçürülür** (növbəti iş illərində istifadə edilə bilər, FIFO). `settings.carryOverAlertYears` (default 2) ildən köhnə qalıq varsa HR-a xəbərdarlıq ("məzuniyyət verilməməsi riski"). ⚠️ Yoxlanmalı. | W |

Bütün qaydalar `shared/rules.js` faylında **saf funksiyalar** kimi yazılır (input → `{code, level, message, params}[]`), klient və server eyni faylı import edir. Hər qayda üçün unit test (§21).

---

## 8. Balans məntiqi (iş ili üzrə)

### 8.1 İş ili
- İş ili **işə qəbul tarixindən** başlayır: `hireDate = 2023-03-15` → iş illəri: `2023-03-15…2024-03-14`, `2024-03-15…2025-03-14`, `2025-03-15…2026-03-14`, `2026-03-15…2027-03-14`.
- Ödənişsiz məzuniyyət və s. iş ilini uzadan hallar (`workYearShiftDays`) — P2, HR əl ilə daxil edir.
- `workYears` sənədləri cron tərəfindən avtomatik açılır (§17).

### 8.2 Bir iş ilinin hüququ (entitlement)
```
entitlement(wy) = base(position)                        // L2, default 21
                + seniorityBonus(stajYears at wy.start)  // L3: 5–10 → 2, 10–15 → 4, 15+ → 6
                + Σ socialGrants (wy-də qüvvədə olan)    // L4
                + Σ otherGrants (kollektiv müqavilə və s.)
                + manualAdjustments (HR, səbəb ilə)
```
Hər komponent `workYears.components[]` daxilində ayrıca saxlanılır: `{type: 'base'|'seniority'|'social'|'collective'|'adjustment', days, source, legalRef}`. Staj = ümumi əmək stajı (`employees.priorExperienceDays` + bu şirkətdəki staj).

### 8.3 Balansın üç göstəricisi
`D` = bu gün. Açıq iş illəri = başlanmış və qalığı > 0 olanlar.

| Göstərici | Formul |
|---|---|
| **Bu günə olan balans** (due today) | `Σ(bağlı iş illərinin qalığı) + round_down(cari_wy.entitlement × keçən_günlər / wy_uzunluğu, 0.01) − cari_wy.used` |
| **Cari balans** (current) | `Σ(bütün açıq iş illərinin entitlement − used)` — yalnız faktiki istifadə (completed + in_progress) çıxılır |
| **İl sonu balansı** (year-end) | `cari balans − Σ(approved/confirmed/ordered, hələ istifadə edilməmiş) − Σ(submitted/hr_review/manager_approval)` — cari iş ilinin sonuna proqnoz |
| **Mövcud (available)** — BR-03 üçün | `cari balans − Σ(təsdiqlənmiş + gözləyən, istifadə edilməmiş)`; `≥ 0` olmalıdır |

> "Bu günə olan balans" informativdir (məs. işdən çıxma kompensasiyası təxmini üçün). Məzuniyyət hüququ BR-03 və BR-10 ilə idarə olunur.

### 8.4 Plan faizi
```
planningBase = cari təqvim ilinə düşən iş illərinin hüququ (pro-rata, il kəsişməsinə görə) + əvvəlki illərdən köçən qalıq
plannedDays  = kampaniya ilində approved + gözləyən (draft daxil deyil) günlər
coveragePct  = plannedDays / planningBase × 100
```
Sadələşdirilmiş variant (`settings.coverageBase = 'available'`): `planningBase = plan göndərilən anda mövcud balans`. Default: `'available'` (izahı daha asandır). ⚠️ HR ilə təsdiqlənməli.

### 8.5 "Balansım necə formalaşır?" izahı (P0)
Hər rəqəmin yanında `ⓘ` ikonu açır:
```
2025-03-15 – 2026-03-14 iş ili
  Əsas məzuniyyət (vəzifə: Mütəxəssis)             21 gün   — Əmək Məcəlləsi, əsas məzuniyyət
  Staja görə əlavə (staj 7 il 2 ay → 5–10 il)        2 gün
  Sosial əlavə (14 yaşadək 2 uşaq)                    2 gün
  = Hüquq                                             25 gün
  İstifadə: Əmr №VAC-2025-0142 (14 gün, əsas)        −14
            Əmr №VAC-2025-0211 (5 gün: 5 əsas)        −5
  = Qalıq                                             6 gün (2 əsas + 4 əlavə) → növbəti illərdə istifadə oluna bilər
```
Mətnlər i18n-dən; chatbot da eyni strukturu istifadə edir (§14).

### 8.6 Silinmə (deduction) nümunəsi
Əməkdaşın açıq iş illəri: WY2024 qalıq 3 (əsas 1, staj 2), WY2025 qalıq 25. 10 günlük məzuniyyət:
`WY2024: əsas 1 + staj 2 = 3` → `WY2025: əsas 7` → əmrdə **"10 gün: 2024-03-15–2025-03-14 iş ilindən 3 gün (1 əsas, 2 əlavə), 2025-03-15–2026-03-14 iş ilindən 7 gün (əsas)"**.
`deductions[]` əmr yarananda **rezerv** edilir, məzuniyyət başlayanda **faktiki** olur, ləğvdə geri qaytarılır.

---

## 9. Məzuniyyət haqqının hesablanması (Estimated) (P0)

> Bu hesablama **təxminidir** və UI-də həmişə "Təxmini — yekun məbləği mühasibat hesablayır" qeydi ilə göstərilir.

### 9.1 Formul
```
avgMonthly = Σ(son 12 təqvim ayının nəzərə alınan qazancı) / 12
avgDaily   = avgMonthly / 30.4                    // settings.avgDaysInMonth
grossPay   = avgDaily × leaveDays                 // leaveDays: bayramlar çıxılmaqla (BR-07)
netPay     = grossToNet(grossPay)                 // §10, sadələşdirilmiş: məzuniyyət haqqı ödəniş ayının əmək haqqına əlavə olunur
```
- 12 aydan az işləyibsə: faktiki işlənmiş ayların cəmi / ay sayı.
- **Data mənbəyi:** `payrollHistory` kolleksiyası (aylıq gross, nəzərə alınan/alınmayan ödənişlər). Data yoxdursa → əməkdaşın `employees.monthlyGross` × 12 ilə sadə təxmin, UI-də "maaş tarixçəsi yoxdur, cari maaşla hesablandı" xəbərdarlığı.
- Rəqəmlər 2 onluq rəqəmə yuvarlaqlaşdırılır (bankir yox, adi yuvarlaqlaşdırma).
- ⚠️ Yoxlanmalı: nəzərə alınan ödənişlərin siyahısı (bonuslar, birdəfəlik ödənişlər) — Nazirlər Kabinetinin orta əmək haqqı qaydası.

### 9.2 Nümunə
Son 12 ayın gross cəmi = 18 000 AZN → `avgMonthly = 1 500` → `avgDaily = 49.34` → 21 gün → **1 036.18 AZN gross**.

### 9.3 Net təsir (ödəniş variantına görə)
- `with_salary` seçilibsə: məzuniyyət haqqı + həmin ayın maaşı birlikdə vergiyə cəlb edilir (bracket dəyişə bilər) → kalkulyator hər iki variantı yan-yana göstərir.

---

## 10. Gross → Net 2026 kalkulyatoru (P0, chatbotda da)

Dərəcələr **`taxRules/2026`** sənədindən oxunur (kodda yox). Seed dəyərləri — **qeyri-neft-qaz, özəl sektor**, aylıq:

### 10.1 Gəlir vergisi (2026)
| Aylıq gross | Vergi |
|---|---|
| ≤ 2 500 AZN | 3% |
| 2 500 – 8 000 AZN | 75 AZN + 2 500-dən artıq hissənin 10%-i |
| > 8 000 AZN | 625 AZN + 8 000-dən artıq hissənin 14%-i |

(Mənbə: 2026 Vergi Məcəlləsi dəyişiklikləri; 3% dərəcəsi 2026 üçündür, 2027 → 5%, 2028 → 7%. `taxRules/{year}` ayrıca saxlanılmalıdır.)

### 10.2 İşçidən tutulan sosial ödənişlər — ⚠️ Yoxlanmalı (seed, HR/mühasibat təsdiq etməli)
| Növ | Seed dəyəri |
|---|---|
| DSMF (məcburi dövlət sosial sığorta) | 200 AZN-dək 3%; 200-dən yuxarı hissəyə 10% |
| İşsizlikdən sığorta | 0.5% |
| İcbari tibbi sığorta | 2 500 AZN-dək 2%; yuxarı hissəyə 0.5% |

Kalkulyator **işəgötürən xərclərini** də (DSMF 22%/…, işsizlik 0.5%, tibbi 2%/0.5%) ayrıca göstərir — "işəgötürənə ümumi xərc". Bütün dərəcələr `taxRules`-da `brackets[]` formatında: `{from, to, rate, fixed}`.

### 10.3 Nümunə (illüstrativ, seed dəyərləri ilə)
Gross 1 500: gəlir vergisi 45.00; DSMF 6 + 130 = 136.00; işsizlik 7.50; tibbi 30.00 → **Net ≈ 1 281.50 AZN**.

### 10.4 Tələblər
- Həm `gross → net`, həm də `net → gross` (iterativ/binary search).
- Sektor seçimi (`private_non_oil`, `oil_gas_state` — sonuncu üçün `taxRules`-da ayrıca cədvəl, P1).
- Hər sətrin izahı (hansı bracket, hansı dərəcə).
- `shared/tax.js` — saf funksiya, unit testlərlə (§21).

---

## 11. İstehsalat təqvimi 2026 — Azərbaycan (P0)

### 11.1 Model
`calendar/{year}` sənədi: `days: { 'YYYY-MM-DD': { type: 'holiday'|'nonworking_transfer'|'mourning'|'working_transfer'|'preholiday_short', nameAz, nameEn } }`. Adi şənbə/bazar avtomatik qeyri-iş günüdür (`settings.weekend = [6,0]`), `working_transfer` istisna edir.
- HR Admin ekranı: il təqvimi (12 ay grid), günə klik → tip dəyiş. "Əvvəlki ildən kopyala" + "Nazirlər Kabinetinin qərarı" istinadı sahəsi.
- Hər il üçün **iş günlərinin, iş saatlarının sayı** (ay/rüb/il) avtomatik hesablanır və göstərilir (40 saatlıq həftə, bayramqabağı qısaldılmış gün −1 saat — ⚠️ Yoxlanmalı).
- 2027 təqvimi kampaniyadan əvvəl daxil edilməlidir — yoxdursa, HR Admin-ə bildiriş və plan kampaniyası açıla bilməz.

### 11.2 2026 seed datası — ⚠️ Nazirlər Kabinetinin 2026 qərarı ilə yoxlanmalı
| Tarix | Gün | Tip |
|---|---|---|
| 1–2 yanvar | Yeni il | holiday |
| 20 yanvar | Ümumxalq Hüzn Günü | mourning (qeyri-iş günü) |
| 8 mart (bazar) | Qadınlar günü | holiday → **9 mart** nonworking_transfer |
| 20–24 mart | Novruz bayramı | holiday |
| 20–21 mart | Ramazan bayramı (Novruzla üst-üstə) | holiday → üst-üstə düşmə və həftəsonu səbəbindən **25, 26, 27, 30 mart** nonworking_transfer (ikinci dərəcəli mənbələrə görə) |
| 9 may (şənbə) | Faşizm üzərində qələbə günü | holiday → **11 may** nonworking_transfer |
| 27–28 may | Qurban bayramı | holiday |
| 28 may | Müstəqillik günü (Qurbanla üst-üstə) | holiday → **29 may** nonworking_transfer |
| 15 iyun | Milli Qurtuluş günü | holiday |
| 26 iyun | Silahlı Qüvvələr günü | holiday |
| 8 noyabr (bazar) | Zəfər günü | holiday → **10 noyabr** nonworking_transfer |
| 9 noyabr | Dövlət Bayrağı günü | holiday |
| 31 dekabr | Dünya azərbaycanlılarının həmrəyliyi günü | holiday |

Rəsmi qərar (Novruz, Ramazan, Qurban tarixləri): Nazirlər Kabinetinin 2026-cı il üçün qərarı (nk.gov.az). Köçürmələr Əmək Məcəlləsinin 105-ci maddəsinə əsasən hesablanır.

### 11.3 Məzuniyyət hesablamasında istifadə
- `isWorkingDay(date)`, `isNonWorking(date)`, `isHoliday(date)` (bayram + bayram səbəbli köçürmə), `nextWorkingDay(date)`, `countLeaveDays(start, end)`, `endDateFor(start, leaveDays)` — `shared/calendar.js`.
- BR-07: `countLeaveDays` təqvim günlərini sayır, `holiday`, `mourning` və `nonworking_transfer` tiplərini çıxır. ⚠️ HR ilə təsdiq: hüzn günü və köçürülmüş günlər çıxılırmı (`settings.excludeFromLeaveTypes` konfiqurasiya olunur).

---

## 12. Əmrlər (əmrləşdirmə) və əmrlərin uçotu

### 12.1 Avtomatik əmrləşdirmə (P0)
- Gündəlik cron (§17) hər `approved`/`confirmed` ərizə üçün: `startDate − settings.orderLeadDays (default 5 təqvim günü)` ≤ bu gün olarsa → əmr yaradır.
- Hesablanmış gün qeyri-iş gününə düşərsə → **əvvəlki iş günü** yaradılır.
- Əmr yaranarkən BR-03 yenidən yoxlanılır; pozulursa əmr yaranmır, HR-a təcili bildiriş.
- Əmr nömrəsi: `VAC-{YYYY}-{NNNN}` (ardıcıl, Firestore **transaction** ilə `counters/orders_{YYYY}`), dublikat yoxdur.
- Əmr statusları: `draft` → `pending_signature` → `signed` → `paid` (payroll) → `executed` (məzuniyyət bitdi) | `cancelled` (ləğv əmri ilə).

### 12.2 Əmrin məzmunu (şablon, AZ — çap/PDF)
- Şirkət adı, əmr №, tarix, "Məzuniyyət verilməsi haqqında".
- Əməkdaş: ad, soyad, ata adı, vəzifə, struktur bölmə, tabel №.
- Məzuniyyət növü (əmək məzuniyyəti — əsas/əlavə), **günlərin sayı**, başlama və bitmə tarixi, **işə çıxma tarixi**.
- **İş ili bölgüsü (məcburi):** hər iş ili üçün dövr və silinən günlər, **əsas / əlavə (növü ilə)** ayrılıqda (§8.6).
- Ödəniş: variant (`before_leave` / `with_salary`), təxmini məbləğ (istəyə bağlı, `settings.showPayOnOrder`).
- Əsas: ərizə № və tarixi.
- İmza blokları: səlahiyyətli şəxs, HR, "Əmrlə tanış oldum" — əməkdaş (canvas imza şəkilləri ilə).
- Şablon `orderTemplates` kolleksiyasında HTML + placeholder (`{{employee.fullName}}`) kimi; HR Admin redaktə edir. Çap: `window.print()` + print CSS; PDF: brauzerin "Save as PDF" (P0), server PDF (P2).

### 12.3 Artıq verilmiş əmrlərin uçotu (P0) — `#/vac/orders`
- **Reyestr:** bütün əmrlər (sistemdə yaradılan + import edilən) — №, tarix, əməkdaş, növ, tarixlər, günlər, iş ili bölgüsü, status, mənbə (`system` | `import` | `manual`).
- **Import:** HR Excel/CSV şablonu yükləyir (sütunlar: tabel №, əmr №, əmr tarixi, başlama, bitmə, günlər, iş ili başlanğıcı, əsas günlər, əlavə günlər, növ). Sistem önizləmə göstərir, xətaları (naməlum əməkdaş, üst-üstə düşmə, balansı mənfiyə salma) sətir-sətir göstərir, təsdiqdən sonra yazır və **balansı yenidən hesablayır**.
- **Manual qeyd:** tək köhnə əmri forma ilə daxil etmək.
- Əmr ləğvi: ləğv əmri yaradılır (`cancelsOrderId`), deduction-lar geri qaytarılır, audit.
- Filtr: il, ay, org, status, mənbə; Excel export.

---

## 13. Bildirişlər (P0 in-app, P1 e-poçt)

`notifications` kolleksiyası: `{userId, type, titleAz, titleEn, bodyAz, bodyEn, link, createdAt, readAt, severity}`. Yuxarı paneldə zəng ikonu + oxunmamış sayı. P1: e-poçt (Vercel funksiyası + SMTP/Resend; açar env-də), gündəlik digest seçimi.

| Kod | Hadisə | Kimə | Nə vaxt |
|---|---|---|---|
| N-01 | Plan kampaniyası açıldı | hamı | kampaniya başlayanda |
| N-02 | Plan faizi limitdən aşağıdır | əməkdaş (+LM son 3 gün) | hər 7 gündən bir, limitə çatana qədər (BR-09) |
| N-03 | Yeni ərizə yoxlamaya gəldi | HR | dərhal |
| N-04 | Təsdiq gözləyir | LM | dərhal + 3 gündən bir xatırlatma |
| N-05 | Ərizə təsdiqləndi / rədd / geri qaytarıldı | əməkdaş | dərhal |
| N-06 | **Toqquşma** — komandada eyni tarixdə başqa məzuniyyət | əməkdaş, LM, HR | ərizə yaradılanda/göndəriləndə və təsdiqdən əvvəl |
| N-07 | **"Vaxtı çatıb — sən çıxmalısan"** | əməkdaş, LM | T−14, T−7 |
| N-08 | Təsdiq cavabı yoxdur (eskalasiya) | HR, LM | T−6 |
| N-09 | Əmr yaradıldı, imza gözləyir | HR, imzalayan, əməkdaş | T−5 |
| N-10 | Ödəniş gözləyir | payroll | əmr imzalananda |
| N-11 | Məzuniyyət başladı / bitdi, işə çıxma tarixi | əməkdaş, LM | start, end |
| N-12 | Köhnə iş ilində istifadə olunmamış qalıq | əməkdaş, HR | aylıq (BR-15) |
| N-13 | Balans düzəlişi edildi | əməkdaş | dərhal |
| N-14 | Növbəti ilin istehsalat təqvimi yoxdur | HR Admin | 1 oktyabrdan etibarən həftəlik |

Bütün bildirişlər idempotentdir: `dedupeKey` (`N-07:{requestId}:T-7`) ilə eyni bildiriş iki dəfə yaradılmır.

---

## 14. AI Chatbot — NextGen Məzuniyyət (P1, Gross→Net hissəsi P0)

- Mövcud `js/chatbot.js` + `api/chat.js` genişləndirilir; yeni **"Məzuniyyət" konteksti** (`js/vacation/chatContext.js`).
- **Giriş paroluna** sahibdir: chatbot paneli açılanda parol soruşulur. **Parol: `2026`** — lakin parol **kodda/repoda saxlanılmır**: Vercel env `CHATBOT_PASSWORD`, yoxlama serverdə (`api/chat-auth.js`), uğurlu yoxlamadan sonra qısa ömürlü HMAC token (`CHATBOT_TOKEN_SECRET`, 12 saat) qaytarılır və `api/chat.js` hər sorğuda tokeni yoxlayır. 5 səhv cəhd → 15 dəqiqə blok (IP üzrə).
- Chatbot **yalnız istifadəçinin RBAC ilə görə bildiyi** datanı alır (Firebase ID token serverdə yoxlanılır; kontekst serverdə qurulur).
- **Bacarıqlar:**
  - "Balansım nə qədərdir və necə formalaşıb?" — §8.5 izahı.
  - "İyulda 14 gün çıxsam nə qədər alaram?" — §9 (tool/funksiya çağırışı ilə deterministik hesab, LLM rəqəm uydurmur).
  - "**Gross 2 000 AZN-in neti nə qədərdir 2026-da?**" — §10 (`shared/tax.js` serverdə çağırılır, LLM yalnız izah edir).
  - "Komandamda avqustda kim məzuniyyətdədir?" — RBAC-a görə.
  - "Hansı günlər bayramdır?" — §11.
  - Əmək Məcəlləsi üzrə ümumi suallar — hüquqi məsləhət olmadığı qeydi ilə.
- **Hesablamalar həmişə kodla**: Groq **tool calling** (`calc_vacation_pay`, `gross_to_net`, `get_balance`, `count_leave_days`, `team_overlaps`) ilə; nəticə cavabda "Təxmini" qeydi ilə.
- Model seçimi və fallback — mövcud `api/chat.js` məntiqi.
- Groq açarı **yalnız** `GROQ_API_KEY` env-dən (§18.3).

---

## 15. Ekranlar

Mövcud tətbiqin sidebar-ına **"Məzuniyyət"** bölməsi əlavə olunur. Hash marşrutlar:

| Marşrut | Ekran | Rollar |
|---|---|---|
| `#/login` | Giriş (Firebase Auth) | hamı |
| `#/vac/me` | Şəxsi kabinet (§6.1) | hamı |
| `#/vac/explain` | Balansım necə formalaşır (§8.5) | hamı (öz) |
| `#/vac/scheduler` | İllik plan (§6.3) | employee+ |
| `#/vac/request/new`, `#/vac/request/:id` | Ərizə formu / detalları, təsdiq tarixçəsi, imza | sahibi, LM, HR |
| `#/vac/team` | Komanda təqvimi, toqquşmalar (§6.4) | employee (məhdud), LM, HR |
| `#/vac/approvals` | Təsdiq növbəsi (HR yoxlama / LM son təsdiq), toplu təsdiq | hr, line_manager |
| `#/vac/tracking` | İcra və izləmə dashboard (§6.8) | hr, hr_admin, viewer, LM (komanda) |
| `#/vac/orders`, `#/vac/order/:id` | Əmrlər reyestri, import, əmr görünüşü/çap/imza (§12) | hr, hr_admin, payroll; employee (öz) |
| `#/vac/calc` | Təxmini məzuniyyət haqqı + Gross→Net (§9, §10) | hamı |
| `#/vac/org` | Org struktur (§6.2) | hamı (oxu), hr_admin (yazı) |
| `#/vac/employee/:id` | Əməkdaşın məzuniyyət profili (HR görünüşü), balans düzəlişi | hr, LM (tabeliyi) |
| `#/vac/calendar` | İstehsalat təqvimi (§11) | hamı (oxu), hr_admin (yazı) |
| `#/vac/settings` | Qaydalar, limitlər, təsdiq zənciri, kampaniyalar, vergi, şablonlar, rollar | hr_admin |
| `#/vac/audit` | Audit log | hr_admin, viewer |

### UI tələbləri
- Dizayn, rənglər, Montserrat, light/dark, mobil (360px) — `SPEC-2.md §6` ilə eyni.
- AZ (əsas) / EN — bütün yeni mətnlər `i18n.js`-də `vac.*` açarları ilə.
- Tarix formatı: `16 noyabr 2026`. Rəqəmlər: `1 036,18 AZN` (AZ), `1,036.18 AZN` (EN) — `Intl.NumberFormat`.
- Ərizə formunda **canlı önizləmə paneli**: günlər, işə çıxma tarixi, iş ili bölgüsü, qaydalar (✅/⚠️/⛔), toqquşmalar, təxmini məbləğ.
- Boş vəziyyətlər, yüklənmə skeletləri, xəta mesajlarında BR kodu.

---

## 16. Data modeli (Firestore)

Bütün sənədlərdə: `createdAt`, `createdBy`, `updatedAt`, `updatedBy`. Tarixlər `YYYY-MM-DD` string (timezone problemlərinin qarşısını almaq üçün; TZ = `Asia/Baku`), timestamp-lər ISO.

| Kolleksiya | Əsas sahələr |
|---|---|
| `users/{uid}` | `email, fullName, roles[], employeeId, orgUnitIds[] (scope), delegateId, delegateFrom, delegateTo, lang` |
| `employees/{id}` | `tabelNo, firstName, lastName, patronymic, email, positionId, orgUnitId, lineManagerId (employeeId), hireDate, priorExperienceDays, monthlyGross, sector, status (active/terminated), terminationDate, extraLeaveGrants[{type, days, from, to, docRef}]` |
| `positions/{id}` | `titleAz, titleEn, baseLeaveDays (21), extraLeaveDays, legalRef` |
| `orgUnits/{id}` | `nameAz, nameEn, parentId, headEmployeeId, path[]` |
| `workYears/{empId_YYYYMMDD}` | `employeeId, start, end, components[{type, days, source, legalRef}], entitlement, used, reserved, pending, remaining, status (open/closed)` |
| `leaveTypes/{id}` | `code (annual_base, annual_extra_seniority, annual_extra_social, unpaid, study, ...), nameAz, nameEn, paid, deductsBalance, legalRef` |
| `planningCampaigns/{year}` | `year, opensAt, closesAt, coverageLimitPct, status` |
| `leavePlans/{id}` | `employeeId, year, requestIds[], coveragePct, status` |
| `leaveRequests/{id}` | `employeeId, planId?, type, startDate, endDate, leaveDays, calendarDays, returnDate, payoutOption, consentSignatureId?, status, urgent, ruleResults[], conflicts[{employeeId, start, end}], deductionsPreview[], approvals[{step, userId, action, comment, at}], supersedesId, orderId` |
| `orders/{id}` | `number, date, employeeId, requestId, type (grant/cancel), cancelsOrderId, startDate, endDate, leaveDays, returnDate, deductions[{workYearId, wyStart, wyEnd, component (base/seniority/social/collective), days}], payoutOption, estimatedGross, status, source (system/import/manual), signatures[], paidAt, paidBy, templateVersion` |
| `deductions/{id}` | `orderId, workYearId, component, days, state (reserved/actual/reverted)` |
| `balanceAdjustments/{id}` | `employeeId, workYearId, days (±), reason, docRef, by, at` |
| `payrollHistory/{empId_YYYYMM}` | `employeeId, month, gross, includedInAverage, excludedItems[]` |
| `calendar/{year}` | `days{date: {type, nameAz, nameEn}}, decreeRef, workingDaysByMonth{}, hoursByMonth{}` |
| `taxRules/{year}` | `sector, incomeTax.brackets[], employee{dsmf[], unemployment[], medical[]}, employer{...}, sourceRef, verified (bool)` |
| `settings/vacation` | `planCoverageLimitPct, coverageBase, coverageReminderEveryDays, reminderDaysBefore[], orderLeadDays, minLeadDays, firstLeaveAfterMonths, maxConcurrentPct, maxConcurrentCount, teamDefinition, approvalChain[], deductionOrder, excludeFromLeaveTypes[], seniorityRules[], avgDaysInMonth, carryOverAlertYears, requireConfirmationForOrder, showPayOnOrder` |
| `orderTemplates/{id}` | `nameAz, html, version, active` |
| `signatures/{id}` | `userId, docType, docId, docHash, imageDataUrl, at, userAgent` |
| `notifications/{id}` | §13 |
| `counters/{name}` | `value` (əmr nömrələri — transaction) |
| `auditLog/{id}` | `actorUid, action, entity, entityId, before, after, at, ip` — yalnız server yazır |

İndekslər (`firestore.indexes.json`): `leaveRequests(employeeId, startDate)`, `leaveRequests(status, startDate)`, `leaveRequests(orgUnitId, startDate)`, `orders(employeeId, date)`, `orders(number)`, `notifications(userId, createdAt desc)`, `workYears(employeeId, start)`.
Toqquşma sorğusu üçün `leaveRequests`-də `orgUnitId` və `lineManagerId` denormalizasiya olunur.

---

## 17. Server API və planlaşdırılmış işlər (cron)

Bütün funksiyalar `api/` qovluğunda, **Firebase ID token** (`Authorization: Bearer`) `firebase-admin` ilə yoxlanılır, rollar custom claims-dən oxunur. Kritik yazılar (status keçidləri, balans, əmrlər) **yalnız server vasitəsilə** — klient birbaşa yaza bilməz (§18.2).

| Endpoint | Metod | Təsvir |
|---|---|---|
| `api/vac/requests` | POST | Ərizə yarat/göndər (qaydalar + toqquşma yoxlaması, `ruleResults` saxlanılır) |
| `api/vac/requests/[id]/transition` | POST | `{action: submit|approve|reject|return|confirm|reschedule|cancel, comment}` — state machine + RBAC |
| `api/vac/preview` | POST | Günlər, işə çıxma, deduction önizləmə, qaydalar, toqquşmalar, təxmini məbləğ (yazmır) |
| `api/vac/balance/[employeeId]` | GET | 3 balans göstəricisi + iş illəri + izah strukturu |
| `api/vac/adjustments` | POST | Balans düzəlişi (hr) |
| `api/vac/orders` | POST | Manual əmr / ləğv əmri |
| `api/vac/orders/[id]/sign` | POST | İmza (hash yoxlaması) |
| `api/vac/orders/[id]/paid` | POST | Payroll ödəniş qeydi |
| `api/vac/orders/import` | POST | Excel/CSV import (`dryRun=true` önizləmə) |
| `api/vac/calc/pay` | POST | Təxmini məzuniyyət haqqı |
| `api/vac/calc/tax` | POST | Gross↔Net |
| `api/admin/users/[uid]/roles` | POST | Custom claims (hr_admin / sys_admin) |
| `api/chat-auth` | POST | Chatbot parolu → token (§14) |
| `api/cron/daily` | GET | Gündəlik iş (aşağıda); `CRON_SECRET` ilə qorunur |

### Gündəlik cron (`vercel.json` → `crons`, hər gün 03:00 UTC = 07:00 Bakı)
1. Yeni iş illərini aç / bitənləri bağla (`workYears`), hüququ yenidən hesabla (staj həddi keçilibsə).
2. T−14 / T−7 xatırlatmalar (N-07), T−6 eskalasiya (N-08).
3. **T−5: avtomatik əmrlər** (§12.1).
4. Status yeniləmələri: `ordered → in_progress → completed`; deduction-ları `actual` et; işə çıxma bildirişi.
5. Plan faizi xatırlatmaları (N-02), köhnə qalıq (N-12), təqvim yoxlaması (N-14).
6. Hər addım idempotent; nəticə `cronRuns/{date}` sənədinə yazılır (sayğaclar, xətalar).

> Vercel Hobby planında cron gündə 1 dəfə ilə məhdudlaşır — bu kifayətdir. Alternativ: Firebase Cloud Functions (Scheduler) — yalnız Blaze planında; default Vercel Cron.

---

## 18. Təhlükəsizlik

### 18.1 Authentication
- Firebase Auth (Email/Password; şirkət domeni ilə Google SSO — P1). Qeydiyyat bağlıdır: istifadəçiləri `hr_admin` / `sys_admin` yaradır (`api/admin/users`), dəvət e-poçtu ilə parol təyini.
- İlk `hr_admin` — `scripts/bootstrap-admin.mjs` (lokal, service account ilə, bir dəfə).

### 18.2 Firestore Security Rules (`firestore.rules`) — P0
Prinsiplər (demo `allow read, write: if true` **bu modul üçün qəbul edilmir**):
- `request.auth != null` hər yerdə.
- `employees`, `workYears`, `orders`, `leaveRequests`: oxu — sahibi (`users/{uid}.employeeId`), LM (tabelik — `lineManagerChain` denormalizasiya edilmiş sahə ilə), scope-dakı `hr`, `hr_admin`, `payroll`, `viewer`.
- Komanda təqvimi üçün ayrıca **`teamCalendar/{orgUnitId}`** proyeksiyası (yalnız `employeeName, start, end, status`) — əməkdaşlar başqalarının ərizələrini deyil, bu proyeksiyanı oxuyur. Server yeniləyir.
- `leaveRequests` klientdən yalnız `draft` yaradıla/redaktə edilə bilər (sahibi tərəfindən); bütün status keçidləri, `orders`, `workYears`, `deductions`, `balanceAdjustments`, `counters`, `auditLog`, `notifications` yaradılması — **yalnız server (admin SDK)**.
- `notifications`: istifadəçi yalnız özününkünü oxuyur və yalnız `readAt` sahəsini yeniləyir.
- `settings`, `calendar`, `taxRules`, `orderTemplates`: oxu — hamı (auth), yazı — `hr_admin`.
- Rules üçün **Firebase Emulator** testləri (`tests/rules.test.mjs`).

### 18.3 Secrets
| Secret | Harada |
|---|---|
| Firebase web config (`apiKey` və s.) | `js/firebase-config.js` — gizli deyil (brauzer üçün) |
| Firebase service account (admin SDK) | Vercel env: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` — **heç vaxt repoya** |
| Groq | Vercel env: `GROQ_API_KEY` |
| Chatbot parolu | Vercel env: `CHATBOT_PASSWORD` (= `2026`), `CHATBOT_TOKEN_SECRET` |
| Cron | Vercel env: `CRON_SECRET` |

> ⚠️ **Hazırkı vəziyyət:** `api/chat.js`-də Groq açarı fayla yazılıb və repoya commit olunub. Bu modula başlamazdan əvvəl: (1) Groq konsolunda açarı **rotate et**, (2) fayldan sil və yalnız `process.env.GROQ_API_KEY` istifadə et, (3) `.env.example` faylı əlavə et (dəyərsiz).

### 18.4 Digər
- Bütün mutasiyalar `auditLog`-a (before/after).
- Server tərəfində input validasiyası (tarix formatı, aralıq, enum-lar), rate limit (mövcud məntiq).
- PII minimumu: chatbot kontekstində maaş datası yalnız sahibinə/payroll-a.
- İmza şəkilləri yalnız sənədə icazəsi olanlara görünür.

---

## 19. Texnologiya, fayl strukturu, deploy

### 19.1 Stek
- Frontend: mövcud — Vue 3 CDN, ES modules, build yoxdur, hash routing. Əlavə: **Chart.js** (CDN), **SheetJS** (mövcud export üçün istifadə olunursa, import üçün də).
- Firebase v10 modular SDK (CDN): `firebase-app`, `firebase-auth`, `firebase-firestore`.
- Server: Vercel Node.js serverless funksiyaları, `firebase-admin`. Kökdə `package.json` (`"type": "module"`, yalnız `dependencies: { "firebase-admin": "^12" }`, `devDependencies` testlər üçün). Vercel Framework preset **Other**, build command boş qalır.
- Testlər: `node --test` (rules/tax/calendar/balance saf funksiyaları), Firebase Emulator (security rules), Playwright smoke test (P1).

### 19.2 Fayl strukturu (əlavələr)
```
/
├── SPEC.md                    ← bu sənəd (məzuniyyət modulu)
├── SPEC-2.md                  ← onboarding modulu
├── package.json               ← yalnız server asılılıqları və testlər
├── .env.example
├── firestore.rules
├── firestore.indexes.json
├── vercel.json                ← cleanUrls + crons
├── shared/                    ← klient VƏ server eyni kodu import edir (saf funksiyalar)
│   ├── calendar.js            isWorkingDay, countLeaveDays, endDateFor, nextWorkingDay
│   ├── balance.js             workYears, entitlement, 3 göstərici, FIFO deductions, explain()
│   ├── rules.js               BR-01…BR-15
│   ├── workflow.js            state machine
│   ├── pay.js                 orta əmək haqqı, təxmini məzuniyyət haqqı
│   └── tax.js                 gross↔net 2026
├── api/
│   ├── chat.js                (mövcud — env-ə keçirilir, vacation konteksti)
│   ├── chat-auth.js
│   ├── _lib/                  firebaseAdmin.js, auth.js (verifyToken, requireRole), audit.js, notify.js
│   ├── vac/…                  §17 endpointləri
│   ├── admin/…
│   └── cron/daily.js
├── js/
│   ├── auth.js                Firebase Auth, claims, session
│   └── vacation/
│       ├── api.js             server çağırışları (ID token ilə)
│       ├── chatContext.js
│       └── views/             me.js, explain.js, scheduler.js, request.js, team.js, approvals.js,
│                              tracking.js, orders.js, order.js, calc.js, org.js, employee.js,
│                              calendar.js, settings.js, audit.js
├── scripts/bootstrap-admin.mjs
└── tests/                     calendar.test.mjs, balance.test.mjs, rules.test.mjs, tax.test.mjs, firestore-rules.test.mjs
```
`shared/*.js` brauzerdə `<script type="module">` ilə, serverdə Node ESM ilə işləməlidir — heç bir Node/brauzer-spesifik API istifadə etmə.

### 19.3 `vercel.json`
```json
{
  "cleanUrls": true,
  "crons": [{ "path": "/api/cron/daily", "schedule": "0 3 * * *" }]
}
```

### 19.4 Deploy
1. **GitHub repo** → Vercel layihəsi (mövcud). `main`-ə push → avtomatik deploy.
2. **Firebase:** Auth (Email/Password) aktiv et; `firestore.rules` və `firestore.indexes.json`-u `firebase deploy --only firestore` ilə yüklə; service account açarı yarat (Firebase Console → Project settings → Service accounts) — dəyərləri **yalnız Vercel env-ə** yaz. (Açarı istifadəçi təqdim edəcək.)
3. **Vercel env:** §18.3 cədvəlindəki bütün dəyişənlər (Production + Preview).
4. `node scripts/bootstrap-admin.mjs <email>` — ilk hr_admin.
5. Ayarlar → Nümunə datanı yüklə (yalnız `?demo=1` və ya boş baza).
6. README-yə bu addımlar əlavə edilir.

### 19.5 Demo rejim
`firebase-config.js` boşdursa — mövcud localStorage demo rejimi saxlanılır: "Rol seç" menyusu ilə rollar, `shared/` funksiyaları klientdə işləyir, cron əvəzinə Ayarlarda **"Gündəlik işi indi işə sal"** düyməsi, `?today=YYYY-MM-DD` ilə tarix simulyasiyası. Bu, Firebase açarları olmadan test/demonstrasiya üçündür.

---

## 20. Nümunə data (seed)

- 3 departament, 5 komanda, ~20 əməkdaş (2 line manager, 1 HR, 1 HR Admin, 1 payroll, 1 viewer).
- Müxtəlif hal: staj 3, 7, 12, 16 il (staj əlavəsi 0/2/4/6); 2 uşaqlı qadın əməkdaş (+2); ilk iş ilində 4 aylıq əməkdaş (BR-10); köhnə iş ilindən qalığı olan (BR-15); limitdən az planlaşdırmış (BR-09).
- 2026 təqvimi (§11.2), `taxRules/2026` (§10), `settings/vacation` default-ları.
- 2026 üçün ~30 təsdiqlənmiş plan, ~10 import edilmiş köhnə əmr, 2 toqquşma halı (eyni komandada eyni tarixlər), 1 əmrləşmə ərəfəsində (bu gün + 5) ərizə.
- 12 aylıq `payrollHistory` (təxmini hesablamalar üçün).
- Demo "bu gün": `?today=2026-12-09`; 2027 kampaniyası açıq.

---

## 21. Qəbul meyarları

### Qaydalar (unit testlərlə)
- [ ] 21 günlük hüquq, hissələr 7+7+7 → BR-01 xətası; 14+7 → keçir.
- [ ] Şənbə, bazar, 20 mart 2026 (Novruz), 9 mart 2026 (köçürmə) başlama tarixləri → BR-02 xətası.
- [ ] 16 mart 2026 (bazar ertəsi) başlayan 14 günlük məzuniyyət: Novruz/Ramazan və köçürülmüş günlər sayılmır, bitmə tarixi və işə çıxma tarixi `settings.excludeFromLeaveTypes`-a uyğun düzgün hesablanır.
- [ ] Balansdan 1 gün çox istəmək → BR-03; gözləyən ərizələr də nəzərə alınır.
- [ ] Staj 4 il 11 ay → 0, 5 il → +2 (iş ilinin başlanğıcına görə).
- [ ] FIFO: əmrdə iş illəri və əsas/əlavə bölgüsü §8.6 nümunəsinə uyğundur.
- [ ] Gross 1 500 / 3 000 / 10 000 AZN üçün gəlir vergisi: 45 / 125 / 905 AZN.
- [ ] Orta günlük = 1 500 / 30.4 = 49.34; 21 gün → 1 036.18.

### Proses
- [ ] Əməkdaş planı göndərir → HR yoxlayır → LM son təsdiq edir; LM öz ərizəsini təsdiq edə bilmir.
- [ ] Komandada eyni tarixdə məzuniyyət varsa, ərizə formunda və LM növbəsində toqquşma göstərilir və bildiriş gedir.
- [ ] Plan faizi < 75% → kabinetdə xəbərdarlıq və həftəlik bildiriş; ≥ 75% → bildirişlər dayanır.
- [ ] T−7 "sən çıxmalısan" bildirişi gəlir; "Təsdiq edirəm" → `confirmed`.
- [ ] T−5-də əmr avtomatik yaranır (qeyri-iş gününə düşərsə əvvəlki iş günü), nömrə unikal, iş ili/əsas-əlavə bölgüsü var.
- [ ] Əmr canvas imza ilə imzalanır, imzadan sonra kilidlənir, çap olunur.
- [ ] Ödəniş variantı (`before_leave` / `with_salary`) əmrdə və payroll siyahısında görünür; `with_salary` razılıq imzasız göndərilə bilmir.
- [ ] Köhnə əmrlərin Excel importu: önizləmə, sətir xətaları, təsdiqdən sonra balans yenilənir.
- [ ] "Balansım necə formalaşır" hər rəqəmi komponentlərə və əmrlərə qədər izah edir.
- [ ] 3 balans göstəricisi (bu günə, cari, il sonu) düzgün hesablanır.

### RBAC və təhlükəsizlik
- [ ] Əməkdaş başqasının ərizəsini/maaşını Firestore-dan birbaşa oxuya bilmir (emulator testi).
- [ ] Klientdən `orders`, `workYears`, status keçidi yazmaq rədd edilir.
- [ ] Repoda heç bir secret yoxdur (`git grep -n "gsk_\|PRIVATE KEY"` boş).
- [ ] Chatbot parolsuz açılmır; parol serverdə yoxlanılır; 5 səhv cəhddən sonra blok.

### Chatbot
- [ ] "Gross 2000 AZN neti?" → `tax.js` nəticəsi ilə eyni rəqəm.
- [ ] "Balansım?" → API-dəki rəqəmlə eyni; başqa əməkdaşın datası soruşulduqda (employee rolu) imtina.

### Ümumi
- [ ] AZ/EN, light/dark, 360px mobil, konsolda xəta yoxdur, Vercel-də build olmadan deploy olunur.

---

## 22. Mərhələlər

**P0 — MVP**
1. `shared/calendar.js` + 2026 təqvimi + testlər.
2. `shared/balance.js` (iş illəri, hüquq, 3 göstərici, FIFO, explain) + testlər.
3. `shared/rules.js`, `shared/workflow.js` + testlər.
4. Firebase Auth + custom claims + `firestore.rules` + `api/_lib`.
5. Şəxsi kabinet, izah ekranı, ərizə formu (canlı önizləmə), scheduler, komanda təqvimi/toqquşma.
6. Təsdiq növbəsi (HR → LM), bildirişlər (in-app).
7. Cron: xatırlatmalar, T−5 avtomatik əmr, status keçidləri.
8. Əmr şablonu, imza paneli, çap; əmrlər reyestri + import.
9. `shared/pay.js`, `shared/tax.js`, kalkulyator ekranı.
10. İcra/izləmə dashboard, Excel export, seed.

**P1**
- AI chatbot məzuniyyət konteksti + parol + tool calling.
- E-poçt bildirişləri, Google SSO, org struktur Excel importu, toplu təsdiq, geri çağırma, Playwright smoke test, neft-qaz/dövlət sektoru vergi cədvəli.

**P2**
- Növbəli iş qrafikləri, ödənişsiz/təhsil/xəstəlik məzuniyyətləri, iş ilinin sürüşməsi, server PDF, ASAN İmza, mühasibat inteqrasiyası.

---

## 23. Açıq suallar (HR / hüquq ilə dəqiqləşdirilməli)

1. Plan faizinin bazası: `available` (cari mövcud balans) yoxsa təqvim ili üzrə pro-rata hüquq? (§8.4)
2. Ümumxalq Hüzn Günü və bayram səbəbli köçürülmüş istirahət günləri məzuniyyət günlərindən çıxılırmı? (BR-07, §11.3)
3. "Ay sonu maaşla ödəniş" variantının hüquqi əsası və razılıq formasının mətni. (L10, §6.6)
4. Təsdiq zəncirində HR yoxlaması məcburidirmi, yoxsa yalnız qayda pozuntusu olduqda?
5. Toqquşma limiti (`maxConcurrentPct`) şirkət üzrə vahiddir, yoxsa komandaya görə fərqli?
6. Əmri kim imzalayır (direktor / HR direktoru / səlahiyyətli şəxs) və əmr şablonunun rəsmi mətni.
7. Orta əmək haqqına daxil edilən/edilməyən ödənişlərin siyahısı (bonus, mükafat).
8. Sosial sığorta və icbari tibbi sığorta dərəcələrinin 2026 üçün dəqiq dəyərləri (§10.2).
9. Əməkdaşın ilk 6 aydan əvvəl məzuniyyət hüququ olan kateqoriyaları. (BR-10)
10. Köhnə əmrlərin importu üçün mənbə fayl formatı (mövcud HR sistemi export-u).
