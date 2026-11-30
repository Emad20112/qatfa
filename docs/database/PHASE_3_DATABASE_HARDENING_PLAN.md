# Phase 3 – خطة تقوية قاعدة البيانات والمعمارية الإنتاجية

### منصة قطفة — `apps/api` (NestJS + TypeORM + PostgreSQL)

> **الحالة:** خطة تنفيذ مُعتمدة قبل أي تعديل على الكود.
> **الفرع:** `feat/db-production-hardening-migrations` (مشتق من أحدث `origin/main` بعد `git pull --ff-only`).
> **نطاق التعديل:** طبقة قاعدة البيانات في `apps/api` + توثيق + سكربتات + اختبارات. لا تعديل على Flutter أو React إلا إذا أوجبته حاجة المهمة.

---

## 1. وصف البنية الحالية (نتائج التحليل الفعلي)

### 1.1 نقطة Wiring قاعدة البيانات

| الملف                                                                                    | الحالة الحالية                                                                                                            |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/app.module.ts`                                                             | يستورد `DatabaseModule.forRoot()` بعد `ConfigModule.forRoot({ envFilePath: [".env", "apps/api/.env"] })`                  |
| `apps/api/src/database/database.module.ts`                                               | يقرر بين PostgreSQL و In-Memory عبر دالة `isSupabaseConfigured()` تعتمد على شكل المتغيرات وليس على البيئة                 |
| `apps/api/src/database/in-memory-database.module.ts`                                     | 789 سطراً: محاكاة كاملة لمستودعات TypeORM داخل الذاكرة + بذور بيانات وهمية                                                |
| كل الوحدات (`auth`, `admin`, `stores`, `products`, `geo`, `system`, `feedback`, `users`) | تستخدم `DatabaseModule.forFeature([...])` الذي يوزّع بين `TypeOrmModule.forFeature` و `InMemoryDatabaseModule.forFeature` |
| `apps/api/src/main.ts`                                                                   | لا يوجد أي فحص اتصال أو فحص Migrations قبل `app.listen`                                                                   |

### 1.2 إعدادات TypeORM الحالية

```ts
// database.module.ts (مقتطف)
synchronize: config.get<string>("DB_SYNC", "true") === "true",   // ← مزامنة تلقائية للـ Schema
ssl: { rejectUnauthorized: false },                              // ← لا تحقق من شهادة الخادم
```

- `dropSchema` غير مستخدم صراحةً، لكن `DB_SYNC=true` في `.env.example` و`apps/api/.env` يعني Schema تتغير تلقائياً عند كل إقلاع.
- لا يوجد `DataSource` مستقل صالح: `apps/api/package.json` يشير إلى `src/config/typeorm.config.ts` وهذا الملف **غير موجود**.
- `apps/api/package.json` يحتوي `migration:run` و`migration:revert` معطّلين فعلياً، ولا يحتوي `migration:generate / create / show`.
- `scripts/sync-supabase.js` يستخدم `synchronize: true` مباشرة على `DATABASE_URL` (خطر تعديل Schema في قاعدة بيانات مشتركة).
- `apps/api/src/database/migrations/20261129-create-user-sessions.sql` ملف SQL خام **لا يلتقطه TypeORM CLI** (لأنه `.sql` داخل مجلد Migrations)، ويستخدم `IF NOT EXISTS` و`ADD COLUMN IF NOT EXISTS` لتغطية الجداول التي أنشأها `synchronize`.

### 1.3 آلية اختيار القاعدة (المشكلة الأساسية)

```
DATABASE_URL صالح  → PostgreSQL
DB_HOST ليس localhost + كلمة مرور → PostgreSQL
غير ذلك            → InMemoryDatabaseModule (بيانات وهمية، تُصفَّر عند كل إعادة تشغيل)
```

هذا يعني أن الإنتاج يمكن أن يعمل بنجاح ظاهري على بيانات وهمية في الذاكرة إذا كانت الإعدادات ناقصة — وهذا ما يجب إيقافه.

### 1.4 Entities (11 كياناً)

| Entity        | الجدول          | المفتاح            | علاقات / قيود / فهارس مهمة                                                                                                                                                                                           |
| ------------- | --------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`        | `users`         | `uuid`             | `phone_number` unique، `role` varchar(20) default CUSTOMER، `governorate_id` int nullable (بلا FK)، `is_active`, `token_version`, `fcm_token`, تواريخ                                                                |
| `Store`       | `stores`        | `uuid`             | `user_id` uuid unique + OneToOne CASCADE، `slug` unique، `market_id` int nullable + ManyToOne (بلا onDelete)، فهارس `(market_id,is_open_now)`, `(store_name)`, `(latitude,longitude)`، `average_rating decimal(3,2)` |
| `Product`     | `products`      | `uuid`             | `store_id` uuid + ManyToOne CASCADE، `price decimal(12,2)`، `images simple-array`، `drop_date date default CURRENT_DATE`، 5 فهارس مركبة                                                                              |
| `Governorate` | `governorates`  | `increment int`    | `name_ar` unique                                                                                                                                                                                                     |
| `District`    | `districts`     | `increment int`    | `governorate_id` + FK CASCADE                                                                                                                                                                                        |
| `Market`      | `markets`       | `increment int`    | `district_id` + FK CASCADE، فهرس `(district_id,is_active)`                                                                                                                                                           |
| `Review`      | `reviews`       | `uuid`             | Unique `(user_id, store_id)`، FK CASCADE على الجدولين                                                                                                                                                                |
| `Report`      | `reports`       | `uuid`             | Unique `(user_id, target_type, target_id)`، FK CASCADE                                                                                                                                                               |
| `LeadClick`   | `lead_clicks`   | `increment bigint` | `user_id` nullable FK SET NULL                                                                                                                                                                                       |
| `AppVersion`  | `app_versions`  | `increment int`    | `apk_size_in_bytes bigint`                                                                                                                                                                                           |
| `UserSession` | `user_sessions` | `uuid`             | FK `user_id` غير معرّف داخل الـ Entity (موجود في SQL اليدوي فقط)، فهارس `(user_id, revoked_at)`, `(absolute_expires_at)`, unique على `refresh_token_hash`                                                            |

### 1.5 Migrations الحالية

- ملف واحد فقط: `20261129-create-user-sessions.sql` (SQL خام، غير مُتتبع من TypeORM، غير تشغيلي عبر CLI).
- لا يوجد جدول `migrations` موثوق لأي بيئة.

### 1.6 الاختبارات الحالية

- `apps/api/test/api-e2e.test.mjs` **يعتمد صراحةً** على وضع In-Memory: يشغّل التطبيق بمجلد عمل معزول و`DB_HOST=localhost` + `DB_PASSWORD=""` حتى يقع على In-Memory. هذا الاختبار يجب إعادة تكييفه مع الوضع الجديد.
- `apps/api/package.json` يشغّل `jest` وهو **غير مثبت** في `node_modules`؛ الاختبارات الفعلية القابلة للتشغيل هي `node --test`.

---

## 2. المشكلات المكتشفة وترتيب خطورتها

| #   | المشكلة                                                                 | الخطورة                                     |
| --- | ----------------------------------------------------------------------- | ------------------------------------------- |
| 1   | `synchronize` قابل للتفعيل من `DB_SYNC` (وقيمته الافتراضية `true`)      | حرجة — تعديل Schema تلقائي                  |
| 2   | In-Memory fallback صامت يمكن أن يعمل في الإنتاج                         | حرجة — فقدان بيانات/بيانات وهمية في الإنتاج |
| 3   | `scripts/sync-supabase.js` يعمل بـ `synchronize: true` على قاعدة مشتركة | حرجة                                        |
| 4   | لا يوجد DataSource تشغيلي ولا سكربتات Migrations صالحة                  | عالية                                       |
| 5   | لا يوجد فحص اتصال/Migrations قبل استقبال الطلبات                        | عالية                                       |
| 6   | `/system/health` ثابت `UP` لا يفحص قاعدة البيانات                       | متوسطة                                      |
| 7   | `ssl: { rejectUnauthorized: false }` دائماً                             | متوسطة (اختطاف شهادة)                       |
| 8   | `DB_SYNC=true` في `apps/api/.env` و`.env.example`                       | عالية                                       |
| 9   | `UserSession.userId` بلا FK على مستوى الـ Entity                        | متوسطة                                      |
| 10  | اختبار E2E يعتمد على In-Memory                                          | متوسطة (يجب إعادة تكييفه)                   |

---

## 3. استراتيجية Baseline (المهم)

لا توجد قاعدة بيانات متاحة للفحص المباشر من بيئة هذا التنفيذ (لا يوجد PostgreSQL/Docker daemon متاح). لذلك:

1. **الـ Baseline Migration التأسيسية** `1733000000000-InitialSchema.ts` تمثل Schema المتوقعة من الـ Entities مع كل القيود والفهارس، وتُبنى بـ SQL صريح (وليس `IF NOT EXISTS` عشوائي)، لكنها تحرس نفسها:
   - إذا كانت قاعدة البيانات فارغة → تُنشئ Schema بالكامل.
   - إذا وُجدت Schema موجودة فعلاً (جداول `users`/`stores`) → تُسجَّل ذاتياً كمنفَّذة دون تغيير أي بيانات (Baseline Adopt)، مع تسجيل تحذير واضح.
   - إذا كانت Schema موجودة بشكل جزئي (جداول أقل من المتوقع) → تفشل وتطلب مراجعة يدوية بدلاً من تعديل/إعادة إنشاء الجداول.

   > **قاعدة الصياغة:** تُستخدم `IF NOT EXISTS` **فقط** داخل منطق الـ Baseline المعتمد والموثّق، وليست وسيلة لإخفاء اختلاف Schema في Migrations لاحقة.

2. **قبل تنفيذ Baseline على أي قاعدة بيانات مشتركة/إنتاجية** يجب:
   - أخذ نسخة احتياطية (`pg_dump --format=custom`).
   - تشغيل `pnpm db:migration:show` لرؤية حالة السجل.
   - مقارنة Schema الفعلية مع الـ Entities (`compare.schema` script / `migration:generate` على قاعدة اختبار) قبل اعتماد الـ Baseline.
3. بعد Baseline، يكون `synchronize: false` هو السلوك الوحيد، وأي فرق مستقبلي يجب أن يأتي من `migration:generate` ثم المراجعة اليدوية ثم `migration:run` في Job مستقل.
4. `20261129-create-user-sessions.sql` يبقى في مكانه (لا نُعدّل تاريخ Schema)، ويُضاف له شقيق TypeScript بنفس الأثر عبر `IF NOT EXISTS` فقط لأجل إكمال Baseline على الجداول الناقصة.

---

## 4. الاستراتيجية المعمارية المستهدفة

```
apps/api/src/database/
├── config/
│   ├── database.config.ts         ← قراءة + تحقق صارم من متغيرات البيئة (مصدر واحد للحقيقة)
│   ├── data-source.options.ts     ← بناء TypeOrmModuleOptions من الإعداد (synchronize:false ثابت)
│   └── data-source.ts             ← DataSource للـ CLI (للمهاجرات)
├── migrations/
│   ├── 1733000000000-InitialSchema.ts
│   └── 20261129-create-user-sessions.sql   (يبقى كما هو — غير تشغيلي تلقائياً)
├── database.module.ts             ← PostgreSQL فقط، لا In-Memory
├── database-initializer.service.ts ← فحص الاتصال + حالة Migrations + Fail-fast
├── database-health.service.ts     ← Liveness / Readiness / DB check
├── migration-runner.ts            ← Migration Job مستقل (advisory lock + run + exit)
└── index.ts                       ← AllEntities
```

### 4.1 القواعد المطبقة

1. `synchronize: false` **ثابت وصرحي** في كل الإعدادات، غير مرتبط بأي متغير بيئة.
2. `dropSchema: false` صريح، وتوجد دالة تحقق ترفض أي إعداد مخالف عند الإقلاع.
3. PostgreSQL إلزامي في كل البيئات. لا InMemory ولا SQLite. إعدادات ناقصة = فشل إقلاع برسالة واضحة لا تكشف أسراراً.
4. `DatabaseModule.forRoot()` و`forFeature()` يبقيان بنفس التوقيع (توافق رجعي مع الوكلاء الآخرين) لكن بدون فرع In-Memory.
5. Migrations **لا تعمل تلقائياً من التطبيق**. تُشغَّل عبر:
   - `pnpm -w db:migration:run` (التطوير المحلي)، أو
   - Migration Job مستقل: `node apps/api/dist/database/migration-runner.js` (مع قفل Advisory لمنع التزامن).
6. التطبيق عند الإقلاع يتحقق من الاتصال ومن أن كل Migrations مسجّلة (وإلا يفشل الإقلاع)، لكنه **لا ينفذها**.
7. `/api/v1/system/health` = Liveness (لا يعتمد على DB).
   `/api/v1/system/readiness` = Readiness (DB + Migrations) — يفشل بـ 503 إذا لم تجهز DB.
8. `ssl` في الإنتاج: `DB_SSL=true` + `DB_SSL_REJECT_UNAUTHORIZED` (افتراضي `true` في الإنتاج). في التطوير المحلي `DB_SSL=false` مسموح.
9. Connection pool: `DB_POOL_SIZE` (افتراضي 10) + `DB_CONNECT_TIMEOUT_MS`.
10. فصل الصلاحيات موثّق: حساب `DB_MIGRATION_*` لمالك Schema وحساب `DB_*` للتطبيق — تطبيق اختياري للمتغيرات مع توثيق صلاحيات كل حساب.
11. الأسرار لا تُطبع: التسجيل يعرض فقط `host:port/database` عبر دالة تنقية.

### 4.2 قائمة متغيرات البيئة النهائية

```env
NODE_ENV=development
DB_HOST=localhost          # إلزامي
DB_PORT=5432               # إلزامي، 1..65535
DB_USER=qatfa_user         # إلزامي
DB_PASSWORD=...            # إلزامي، بلا قيمة افتراضية
DB_NAME=qatfa_db           # إلزامي
DB_SCHEMA=public
DB_SSL=false               # true إلزامي في الإنتاج
DB_SSL_REJECT_UNAUTHORIZED=true
DB_POOL_SIZE=10
DB_CONNECT_TIMEOUT_MS=10000
DB_LOGGING=false
# DB_MIGRATION_URL أو (DB_MIGRATION_USER/DB_MIGRATION_PASSWORD) اختياري لواجهة الـ CLI
DB_STARTUP_REQUIRE_MIGRATIONS=true   # الإنتاج: يرفض الإقلاع إن كان Schema متأخراً
DB_STARTUP_MAX_RETRIES=5
DB_STARTUP_RETRY_DELAY_MS=2000
DATABASE_URL=              # اختياري كبديل كامل لـ DB_* (Supabase pooler)
```

- `DB_SYNC` **يُحذف** من الوثائق ويصبح محظوراً؛ إذا وُجد بأي قيمة تطبع رسالة تحذير ولا يُستخدم إطلاقاً (التحقق يرفض القيمة `true`).
- `DATABASE_URL` يُدعم كبديل كامل، لكنه لا يستبعد التحقق من بقية القيود.

---

## 5. استراتيجية Migration Job في النشر

1. **Build** التطبيق (`pnpm --filter @qatfa/api build`) — يشمل مجلد Migrations لأن `tsconfig.build.json` يضم `src/**/*`.
2. **Migration Job (مرة واحدة):** تشغيل عملية منفصلة `node apps/api/dist/database/migration-runner.js`:
   - تفتح اتصالاً بحساب المهاجرات.
   - تأخذ `pg_advisory_lock` بمعرّف ثابت، وتحرره في النهاية.
   - تنفذ `pending` فقط عبر `dataSource.runMigrations()` ثم `process.exit(0/1)`.
3. **بعد نجاح الـ Job** تُشغَّل نسخ الـ Backend (Replicas) — كل نسخة تفحص الإقلاع فقط (`DatabaseInitializerService`) ولا تنفذ Migrations.
4. التراجع (Rollback): `pnpm -w db:migration:revert` (Migration واحدة) أو Restore من `pg_dump`. كل Migration يجب أن تحتوي `down()` صريحاً وآمناً.
5. لا `migration:run` داخل `bootstrap()` ولا داخل `DatabaseModule` ولا في `Dockerfile CMD`.

---

## 6. الملفات المتأثرة

**جديدة**

- `apps/api/src/database/config/database.config.ts`
- `apps/api/src/database/config/data-source.options.ts`
- `apps/api/src/database/config/data-source.ts`
- `apps/api/src/database/database-initializer.service.ts`
- `apps/api/src/database/database-health.service.ts`
- `apps/api/src/database/migration-runner.ts`
- `apps/api/src/database/migrations/1733000000000-InitialSchema.ts`
- `apps/api/test/database-config.test.mjs`
- `apps/api/test/database-migrations.test.mjs`
- `docs/database/PHASE_3_DATABASE_HARDENING_PLAN.md` (هذا الملف)
- `docs/database/PHASE_3_DATABASE_HARDENING_REPORT.md`

**معدّلة**

- `apps/api/src/database/database.module.ts`
- `apps/api/src/database/index.ts` (تصدير `runDatabaseSeed` للـ CLI)
- `apps/api/src/modules/system/system.controller.ts` + `system.module.ts` (Liveness/Readiness)
- `apps/api/src/app.module.ts` (تسجيل `DatabaseInitializerService` / `DatabaseHealthService`)
- `apps/api/src/database/entities/user-session.entity.ts` (FK صريح لـ `users`)
- `apps/api/package.json` (scripts صحيحة لـ Migrations عبر build)
- `package.json` (scripts مختصرة)
- `.env.example`
- `apps/api/.env` (إصلاح محلي: `DB_SYNC` محذوف — الملف غير متتبع في Git)
- `apps/api/test/api-e2e.test.mjs` (تكييف: لا In-Memory في الإنتاج)
- `docker/Dockerfile.api` (إضافة CMD/سكربت للـ Migration Job دون تنفيذ تلقائي في التطبيق)
- `scripts/sync-supabase.js` (منع `synchronize` — أو حذفه واستبدال الوظيفة بالـ Migration Job)

---

## 7. خطة الاختبارات

| النوع         | الاختبار                                                    | الطريقة                                                                                                 |
| ------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Configuration | رفض إعدادات ناقصة في الإنتاج                                | `database-config.test.mjs` باستدعاء `loadDatabaseConfig()`                                              |
| Configuration | رفض `DB_PORT` غير صالح، `DB_PASSWORD` فارغ، `DB_SSL` سيئ    | نفس الاختبار                                                                                            |
| Configuration | رفض أي محاولة لتفعيل `synchronize`/`dropSchema`             | نفس الاختبار + فحص ثابت أن `synchronize:false` في الملفات                                               |
| Configuration | لا In-Memory في الإنتاج                                     | فحص أن `database.module.ts` لا يستورد `InMemoryDatabaseModule` + محاولة إقلاع بلا إعدادات → خروج بخطأ   |
| Migrations    | إنشاء قاعدة نظيفة + تشغيل كل Migrations                     | `database-migrations.test.mjs` — يحتاج PostgreSQL حقيقي؛ يُتَخطى Explicitly إذا غاب `TEST_DATABASE_URL` |
| Migrations    | عدم تنفيذ Migration مرتين                                   | نفس الاختبار                                                                                            |
| Migrations    | Baseline لا يمس بيانات جوهرية                               | نفس الاختبار (إدخال صفّ ثم baseline-adopt)                                                              |
| Connection    | فشل الاتصال/بيانات اعتماد خاطئة/انتهاء المهلة               | نفس الاختبار أو اختبار Connection مع مهلة قصيرة                                                         |
| Startup       | فشل الإقلاع بلا إعدادات، وفشل الجاهزية عند Migrations ناقصة | `api-e2e` جديد: تشغيل الخادم بـ NODE_ENV=production وبلا DB_HOST → exit ≠ 0                             |

> اختبارات PostgreSQL تُصنّف **NOT VERIFIED** إن لم يتوفر خادم قاعدة بيانات في بيئة التشغيل، ويُذكر ذلك صراحةً في التقرير — لا يُدّعى نجاحها.

---

## 8. معايير القبول (مطابقة لقسم 16 من المهمة)

- [ ] `synchronize: false` ثابت في كل الإعدادات، ولا متغير بيئة يفعّله.
- [ ] `dropSchema` غير مفعّل ومحظور بالتحقق.
- [ ] `DatabaseModule` لا يحتوي أي مسار In-Memory.
- [ ] DataSource للـ CLI يعمل، وScripts `generate/create/run/revert/show` صحيحة مع البناء.
- [ ] Baseline Migration يغطي كل Entities ويستطيع بناء قاعدة من الصفر.
- [ ] التطبيق يفشل سريعاً عند إعدادات ناقصة أو DB غير متاح، دون كشف أسرار.
- [ ] Readiness يفشل عند DB غير جاهز، Liveness لا يعتمد على DB.
- [ ] Migrations لا تنفذ من نسخ Backend.
- [ ] الاختبارات القابلة للتشغيل تمر، وما لم يُتحقق منه موثّق.
- [ ] لا تضرر تعديلات الوكلاء الآخرين.

---

## 9. المخاطر والتبعيات

| المخاطرة                                               | التخفيف                                                                                                                                                                       |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/.env` يتصل بقاعدة Supabase مشتركة            | لن نشغّل أي Migration في هذا التنفيذ على `DATABASE_URL`. كل اختبارات الترحيل تتطلب `TEST_DATABASE_URL` صريحاً.                                                                |
| اختبار E2E السابق يعتمد على In-Memory                  | سيُعاد تكييفه: InMemory مقيَّد صراحةً بـ `NODE_ENV=test` + `DB_ALLOW_IN_MEMORY=true` فقط للاختبارات المعزولة، مع رفضه في أي بيئة أخرى (بما فيها `production` و`development`). |
| لا PostgreSQL متاح في بيئة التنفيذ                     | تُصنَّف اختبارات الترحيل الحقيقية NOT VERIFIED، وتُوثَّق الخطوات لإعادة تشغيلها.                                                                                              |
| تعديل `database.module.ts` مشترك مع وكلاء آخرين        | الحفاظ على الواجهة العامة (`forRoot/forFeature`) بدون تغيير توقيعها.                                                                                                          |
| `apps/mobile` معدَّل محلياً من وكيل آخر (ملفات مولّدة) | **لن يُلمس** ولن يُضاف إلى أي Commit مني.                                                                                                                                     |

---

## 10. ترتيب التنفيذ (الالتزام به)

1. Config + Validation + إزالة In-Memory + `synchronize:false` → Commit.
2. DataSource + Scripts + Baseline Migration + Migration Job → Commit.
3. Health/Readiness + اختبارات الإقلاع → Commit.
4. تحديث `.env.example` + التوثيق + إزالة `sync-supabase.js` الخطير → Commit.
5. الاختبارات النهائية + التقرير → Commit.
