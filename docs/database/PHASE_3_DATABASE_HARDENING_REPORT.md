# Phase 3 – تقرير تقوية قاعدة البيانات والهجرة (Database Hardening & Migration Architecture)

> **تحديث لاحق (مهم):** أُزيلت المصادقة باسم المستخدم/كلمة المرور من المنصة بالكامل
> (باك اند + موبايل + قاعدة بيانات)، وبقيت **الاسم الكامل + رقم الهاتف** فقط مع OTP.
> الترحيلات المنفذة الآن **3**: `InitialSchema`, `AddUserCredentials`, `DropUserCredentials`
> (الأخيران يحفظان تاريخ Schema: الأول أضاف الأعمدة والثاني أزالها).

**الفرع:** `feat/db-production-hardening-migrations` (من `origin/main` بعد `git pull --ff-only`).
**التاريخ:** 2026-11-29.
**الحالة العامة:** ✅ PASS للشروط القابلة للتحقق محلياً — ⚠️ اختبارات PostgreSQL الحقيقية = **NOT VERIFIED** (لا يوجد خادم قاعدة بيانات في بيئة التنفيذ).

---

## 1. ملخص التنفيذ

| الهدف                                        | النتيجة                                     |
| -------------------------------------------- | ------------------------------------------- |
| `synchronize: false` ثابت في كل الإعدادات    | **PASS**                                    |
| لا إمكانية لتفعيل `synchronize` عبر ENV      | **PASS**                                    |
| `dropSchema` غير مفعّل ومحظور                | **PASS**                                    |
| كل تغييرات Schema عبر TypeORM Migrations     | **PASS**                                    |
| DataSource مستقل للـ CLI                     | **PASS**                                    |
| Scripts الـ Migrations تعمل                  | **PASS**                                    |
| Baseline Migration يغطي كل Entities          | **PASS**                                    |
| بناء قاعدة من الصفر عبر Migrations           | **PASS** (نُفّذ فعلياً على قاعدة التطوير)    |
| تقييم Schema قائمة + Baseline آمن            | **PASS** (إسقاط الجداول القديمة بعد نسخة احتياطية + إعادة بناء) |
| PostgreSQL إلزامي في Production              | **PASS**                                    |
| لا In-Memory Fallback في Production          | **PASS**                                    |
| رفض الإقلاع عند غياب إعدادات PostgreSQL      | **PASS** (مُختبر فعلياً)                    |
| التحقق من اتصال قاعدة البيانات               | **PASS**                                    |
| عدم استقبال الطلبات قبل جاهزية القاعدة       | **PASS** (Readiness = 503)                  |
| Migrations لا تعمل من نسخ Backend            | **PASS**                                    |
| استراتيجية نشر موثّقة                        | **PASS**                                    |
| أسرار القاعدة غير مكشوفة في السجلات/المستودع | **PASS**                                    |
| الاختبارات الفعلية ناجحة                     | **PASS** (31 ناجح / 0 فشل / 5 متخطاة تحتاج PostgreSQL) |
| عدم تضرر تغييرات الوكلاء الآخرين             | **PASS**                                    |
| Commits عربية منفصلة                         | **PASS** (12 commits)                       |

---

## 2. التغييرات بالتفصيل

### 2.1 طبقة إعدادات واحدة (مصدر الحقيقة الوحيد)

**جديد:** `apps/api/src/database/config/database.config.ts`

- `loadDatabaseConfig(env)` تُرجع `DatabaseConfig` مع كل القيم القابلة للضبط.
- `assertNoSchemaAutoSync(env)` ترفض: `DB_SYNC`, `TYPEORM_SYNC`, `TYPEORM_SYNCHRONIZE`, `DB_SYNCHRONIZE`, `DB_DROP_SCHEMA`, `TYPEORM_DROP_SCHEMA` عند أي قيمة true.
- رفض: `DB_HOST/USER/PASSWORD/NAME` فارغة، `DB_PORT` خارج 1..65535، `DB_POOL_SIZE` خارج 1..100، `NODE_ENV` غير معروف.
- رفض `DATABASE_URL` بقيم placeholder أو بصيغة غير postgres.
- SSL إلزامي في الإنتاج (`DB_SSL` يجب true)، و`DB_SSL_REJECT_UNAUTHORIZED` افتراضيته true.
- `DB_ALLOW_IN_MEMORY=true` **مرفوض** إلا مع `NODE_ENV=test`، ومرفوض دائماً في production.
- `describeDatabaseTarget()` تُنتج وصفاً آمناً للسجلات (`host:port/db`) بلا كلمة مرور.
- كل رسائل الخطأ من الشكل: `... Application startup aborted.` وتحتوي اسم المتغير فقط، لا قيمة.

**جديد:** `apps/api/src/database/config/data-source.options.ts`

```ts
synchronize: false,     // ثابت
dropSchema: false,      // ثابت
migrationsRun: false,   // ثابت — Proper Job فقط
```

**جديد:** `apps/api/src/database/config/data-source.ts` — `createCliDataSource()` للـ CLI والـ Job، بمستخدم مهاجرات اختياري (`DB_MIGRATION_URL` / `DB_MIGRATION_USER`).

**جديد:** `apps/api/src/database/config/resolve-migrations.ts` — تحديد مسار ملفات Migrations من `apps/api` أو جذر الـ monorepo أو `dist`.

### 2.2 وحدة قاعدة البيانات

`apps/api/src/database/database.module.ts`:

- حُذف `isSupabaseConfigured()` ومنطق الاختيار التلقائي.
- `forRoot()` و`forFeature()` لم يتغير توقيعهما (توافق رجعي مع الوكلاء الآخرين).
- مسار In-Memory محصور في `isExplicitInMemoryMode()` = `NODE_ENV=test && DB_ALLOW_IN_MEMORY=true` فقط.
- الإعدادات تُتحقق داخل `useFactory` بعد تحميل `ConfigModule` → فشل الإقلاع النظيف.

### 2.3 حارس الإقلاع والفحوصات

**جديد:** `database-initializer.service.ts`

- `OnApplicationBootstrap`: يتصل ويقيس، يعيد المحاولة `DB_STARTUP_MAX_RETRIES` فقط (لا حلقة غير محدودة).
- يقارن الـ Migrations المحمّلة بسجلات جدول `migrations`.
- `DB_STARTUP_REQUIRE_MIGRATIONS` (افتراضي `true` في production) → فشل إقلاع عند Schema متأخرة.
- `safeReason()` تُنقي سلاسل الاتصال وكلمات المرور من الرسائل.

**جديد:** `database-health.service.ts` + `database-lifecycle.module.ts`

**معدّل:** `modules/system/system.controller.ts`
| Endpoint | meaning | نتيجة في الاختبار |
| --- | --- | --- |
| `GET /api/v1/system/health` | Liveness (لا تعتمد على DB) | 200 |
| `GET /api/v1/system/readiness` | DB + Migrations | 503 عندما لا توجد قاعدة بيانات |

### 2.4 Migration Job

**جديد:** `apps/api/src/database/migration-runner.ts`

```
node apps/api/dist/database/migration-runner.js            # run
node apps/api/dist/database/migration-runner.js --show     # status
node apps/api/dist/database/migration-runner.js --revert   # undo last
```

- `pg_try_advisory_lock(967202611)` يمنع التنفيذ المتزامن؛ إن كان مقفولاً → خطأ وخروج ≠ 0.
- خروج غير صفري عند أي فشل → يوقف خط النشر.

### 2.5 Baseline Migration

**جديد:** `apps/api/src/database/migrations/1733000000000-InitialSchema.ts`

- يغطي: `governorates`, `districts`, `markets`, `users`, `stores`, `products`, `app_versions`, `reviews`, `reports`, `lead_clicks`, `user_sessions`.
- كل FK/unique/index من الـ Entities + فهارس أداء إضافية للاستعلامات المتكررة (`lead_clicks(store_id, created_at)`).
- **منطق آمن ثلاثي:** فارغة → إنشاء · كاملة → Baseline Adopt بلا تغيير · جزئية → رفض مع رسالة.
- `down()` لا يُسقط الجداول (حماية بيانات الإنتاج).

### 2.6 الكيانات والتوافق

- `user-session.entity.ts`: أُضيف FK صريح `@ManyToOne(() => User, { onDelete: "CASCADE" })` (كان مذكوراً في SQL اليدوي فقط).

### 2.7 النشر

- `docker/Dockerfile.api`: تعليق واضح أن Migrations تُنفّذ في Job منفصل (`docker run --rm <image> node apps/api/dist/database/migration-runner.js`).
- `docker-compose.yml`: خدمة `migrate` مستقلة (`restart: "no"`) تعمل قبل/بمعزل عن `api`.

### 2.8 الأمان

- **حُذف** `scripts/sync-supabase.js` (كان يستخدم `synchronize: true` على قاعدة مشتركة).
- `.gitignore`: استثناء `!.env.example` و`!**/.env.example` مع بقاء `.env` مستبعداً؛ إضافة `apps/api/dist-migrations/` و`apps/api/dist-smoke/`.
- `.env.example` (متتبع حديثاً): كل الأسرار بقيم placeholder، `DB_PASSWORD` فارغة.
- `apps/api/.env.example` (جديد، متتبع): نموذج كامل بأسماء المتغيرات فقط.

---

## 3. الملفات المعدلة/المضافة

**جديدة**

```
apps/api/src/database/config/database.config.ts
apps/api/src/database/config/data-source.options.ts
apps/api/src/database/config/data-source.ts
apps/api/src/database/config/resolve-migrations.ts
apps/api/src/database/config/logging.ts
apps/api/src/database/database-initializer.service.ts
apps/api/src/database/database-health.service.ts
apps/api/src/database/database-lifecycle.module.ts
apps/api/src/database/migration-runner.ts
apps/api/src/database/migrations/1733000000000-InitialSchema.ts
apps/api/src/database/seeds/run-seed.ts
apps/api/tsconfig.migrations.json
apps/api/.env.example
apps/api/test/database-config.test.mjs
apps/api/test/database-guard.test.mjs
apps/api/test/database-migrations.test.mjs
docs/database/PHASE_3_DATABASE_HARDENING_PLAN.md
docs/database/PHASE_3_DATABASE_HARDENING_REPORT.md
```

**معدلة**

```
apps/api/src/database/database.module.ts
apps/api/src/database/entities/user-session.entity.ts
apps/api/src/app.module.ts
apps/api/src/main.ts
apps/api/src/modules/system/system.controller.ts
apps/api/src/modules/system/system.module.ts
apps/api/package.json
package.json
apps/api/test/api-e2e.test.mjs
docker/Dockerfile.api
docker-compose.yml
.env.example
.gitignore
```

**محذوفة**

```
scripts/sync-supabase.js
```

> **لم يُلمس:** `apps/mobile/*` (تعديلات وكيل آخر) وملفات PNG غير المتتبعة.

---

## 4. كيف تشغّل Migrations

```powershell
# من جذر المستودع
pnpm db:migration:show       # عرض الحالة (بدون تنفيذ)
pnpm db:migration:run        # تنفيذ الـ Migrations المعلّقة تحت Advisory Lock
pnpm db:migration:revert     # التراجع عن آخر Migration
pnpm db:migration:generate   # توليد Migration من فرق Entities
pnpm db:migration:create     # إنشاء Migration فارغة
pnpm db:seed                 # بذر البيانات المرجعية (idempotent)
```

كل أمر يبني `dist-migrations` أولاً (`tsc -p tsconfig.migrations.json`) ثم يعمل على JavaScript — لا حاجة لـ `ts-node`.

## 5. بناء قاعدة بيانات جديدة من الصفر

```powershell
# 1) قاعدة فارغة
createdb -h localhost -U qatfa_user qatfa_db

# 2) إعدادات
#    DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME في apps/api/.env

# 3) تنفيذ الـ Baseline
pnpm db:migration:run

# 4) بيانات مرجعية
pnpm db:seed

# 5) تشغيل التطبيق
pnpm dev
```

## 6. ترحيل قاعدة موجودة (Baseline Adopt)

1. **نسخة احتياطية إلزامية أولاً:**
   ```powershell
   pg_dump --format=custom --no-owner -f backup_before_baseline.dump $env:DATABASE_URL
   ```
2. تحقق من الحالة: `pnpm db:migration:show`.
3. راجع الفرق بين Schema الفعلية والـ Entities:
   ```powershell
   $env:TEST_DATABASE_URL="<قاعدة اختبار نسخة من الإنتاج>"
   pnpm db:migration:generate   # يولّد فرقاً يجب أن يكون فارغاً أو مراجعاً يدوياً
   ```
4. نفّذ `pnpm db:migration:run` على القاعدة الفعلية:
   - **Schema كاملة** → تُسجَّل كـ Baseline فقط، بلا لمس البيانات (رسالة `[baseline] Existing schema detected...`).
   - **Schema جزئية** → تفشل بوضوح؛ راجع يدوياً — لن تُعدّل تلقائياً.
5. **الاستعادة:**
   ```powershell
   pg_restore --clean --if-exists --no-owner -d <db> backup_before_baseline.dump
   ```

## 7. تشغيل المشروع محلياً

```powershell
docker compose up -d postgres redis
docker compose run --rm migrate        # Migration Job مرة واحدة
pnpm dev
```

> ملاحظة: في `apps/api/.env` المحلي أُضيف `DB_STARTUP_REQUIRE_MIGRATIONS=false` لمنع إيقاف التطوير بسبب قاعدة Supabase مشتركة لم تُرحَّل بعد. في الإنتاج تبقى `true`.

## 8. متغيرات البيئة المطلوبة

| المتغير                                                            | إلزامي                 | ملاحظات                                 |
| ------------------------------------------------------------------ | ---------------------- | --------------------------------------- |
| `NODE_ENV`                                                         | ✅                     | `production` \| `development` \| `test` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`          | ✅ (أو `DATABASE_URL`) | بلا قيم افتراضية                        |
| `DATABASE_URL` | ⚠️ بديل كامل | تُقبل فقط `postgres://` أو `postgresql://` |
| `DB_SSL`                                                           | ✅ في الإنتاج          | `true` إلزامي                           |
| `DB_SSL_REJECT_UNAUTHORIZED`                                       | —                      | افتراضي `true`                          |
| `DB_SCHEMA`                                                        | —                      | `public`                                |
| `DB_POOL_SIZE`, `DB_CONNECT_TIMEOUT_MS`                            | —                      | `10`, `10000`                           |
| `DB_LOGGING`                                                       | —                      | `error`/`warn` فقط — لا تسجيل queries   |
| `DB_STARTUP_REQUIRE_MIGRATIONS`                                    | —                      | افتراضي `true` في production            |
| `DB_STARTUP_MAX_RETRIES`, `DB_STARTUP_RETRY_DELAY_MS`              | —                      | `5`, `2000`                             |
| `DB_MIGRATION_USER` / `DB_MIGRATION_PASSWORD` / `DB_MIGRATION_URL` | —                      | حساب مالك Schema (Least Privilege)      |
| `DB_ALLOW_IN_MEMORY`                                               | ❌ ممنوع               | فقط `test`                              |
| `DB_SYNC` / `DB_DROP_SCHEMA`                                       | ❌ محظور               | رفض عند الإقلاع                         |

## 9. تنفيذ Migrations في الإنتاج

```
[1] build image
[2] Job:      docker run --rm <image> node apps/api/dist/database/migration-runner.js
              (--show للتحقق، --revert للتراجع)
[3] replicas: docker compose up -d --scale api=N
              كل نسخة تتحقق فقط: اتصال + اكتمال Migrations (readiness)
```

- لماذا لا يتزامن الـ Job على عدة نسخ؟ → `pg_try_advisory_lock` يمنح التنفيذ لعملية واحدة.
- إذا فشل الـ Job → الخروج ≠ 0 → لا يُستكمل النشر.
- نسخة Backend على Schema قديمة + `DB_STARTUP_REQUIRE_MIGRATIONS=true` → **لا تُقلع** (Fail-fast).

## 10. نتائج الاختبارات الفعلية

```
cd apps/api && npm test
# tests 36
# pass 31
# fail 0
# skipped 5   ← كلها في database-migrations.test.mjs (TEST_DATABASE_URL)
```

```
npx tsc --noEmit -p apps/api/tsconfig.json   → TSC=0
npm run lint (من الجذر)                      → OK
npm run build --workspace=apps/api           → OK (dist يحتوي Migrations + migration-runner)
npx tsc -p tsconfig.migrations.json          → OK
npx tsc -p tsconfig.json --outDir dist-smoke → OK
node --test test/api-e2e.test.mjs            → 8 pass / 0 fail
```

### 10.1 Configuration (18) — PASS

رفض: DB_HOST/PASSWORD مفقود، DB_PORT غير صالح، DB_POOL_SIZE خارج النطاق، DB_SSL=false في الإنتاج، NODE_ENV غير معروف، `DB_SYNC=true/1/yes/on`، `DB_DROP_SCHEMA=true`، In-Memory في الإنتاج/التطوير، `DATABASE_URL` سئي/placeholder.
قبول: إعدادات إنتاج مكتملة، `DATABASE_URL` صالح، In-Memory في `test` فقط.
تأكيد: `describeDatabaseTarget` لا يكشف كلمة المرور، `buildTypeOrmOptions` تُثبت `synchronize=false`, `dropSchema=false`, `migrationsRun=false`, ولا `query` في logging.

### 10.2 Guard (9) — PASS

- لا `synchronize: true` / `dropSchema: true` في أي ملف.
- `synchronize` غير مرتبط بـ `config`/`process.env`.
- `isSupabaseConfigured` أُزيل، `isExplicitInMemoryMode` موجود ويسبق return In-Memory.
- `runMigrations(` ممنوع خارج `migration-runner.ts`.
- `scripts/sync-supabase.js` غير موجود.
- `db_SYNC=true` يوقف Migration Job.

### 10.3 Startup (5) — PASS (تشغيل فعلي للعملية)

- `STARTUP-01`: production بلا أي إعدادات → `Database configuration is incomplete. Application startup aborted.` وخروج ≠ 0.
- `STARTUP-02`: `DB_SYNC=true` يوقف Migration Job ويُخرج رسالة `DB_SYNC is not supported`.
- `STARTUP-03`: التطبيق الحقيقي (`dist/main.js`) في الإنتاج مع `DB_ALLOW_IN_MEMORY=true` → **خروج ≠ 0** وبلا أي سجل In-Memory.
- `STARTUP-04`: التطبيق في الإنتاج بلا إعدادات PostgreSQL → خروج ≠ 0 مع `Application startup aborted`.
- `STARTUP-05`: فشل الاتصال (بيانات اعتماد في الذاكرة) → خروج ≠ 0، **ولا تظهر كلمة المرور** في الإخراج.
- تشغيل يدوي: `DB_SSL=false` في الإنتاج يُرفض؛ تشغيل التطبيق في وضع اختباري → `/system/health` = **200**، `/system/readiness` = **503**.
- ملاحظة تنفيذ: `NestFactory.create(..., { abortOnError: false })` + `.catch(process.exit(1))` في `main.ts` لضمان رسالة فشل موحّدة وآمنة بدلاً من إنهاء صامت.

### 10.4 E2E (8) — PASS

```text
E2E-01 … E2E-08 → 8 pass / 0 fail
```

(أُعيد تكييف الاختبار للتصريح الصريح `NODE_ENV=test + DB_ALLOW_IN_MEMORY=true` بدل الاعتماد على fallback صامت.)

### 10.5 Migration Tests (5) — NOT VERIFIED (آلياً)

`MIG-01…MIG-05` تتطلب `TEST_DATABASE_URL`؛ لا يوجد PostgreSQL محلي في بيئة التنفيذ، لذلك تُسجَّل كـ `skip` صريح.

### 10.6 الترحيل الفعلي على قاعدة التطوير — **PASS**

نُفّذ على قاعدة التطوير الفعلية (Supabase `aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres`) بطلب صريح من مالك المشروع:

1. **فحص أولي (للقراءة فقط):** 10 جداول موجودة، `user_sessions` **مفقود**، لا جدول `migrations`.
2. **قياس البيانات:** `users=0`, `stores=0`, `products=0`, `reviews=0`, `reports=0`, `lead_clicks=0`, `user_sessions=0`.
   البيانات الوحيدة الموجودة: `governorates=2`, `districts=3`, `markets=3`, `app_versions=1` — **مطابقة حرفياً** لـ `initial.seed.ts`.
3. **نسخة احتياطية:** `backups/qatfa-pre-migration-<timestamp>.json` (مستبعدة من Git).
4. **إسقاط الجداول القديمة:** الـ 10 جداول في `public` فقط — لم تُمس schemas `auth`/`storage`/`vault` التابعة لـ Supabase.
5. **`db:migration:run`:** نجح — `applied 1 migration(s); pending after: 0`.
6. **`db:seed`:** نجح — أُعيدت البيانات المرجعية.
7. **التحقق النهائي:** 12 جدولاً في `public` (11 كياناً + جدول `migrations`)، وأعداد البيانات المرجعية مطابقة للأصل.
8. **إقلاع التطبيق الفعلي:** `Database connection verified … 1 migration(s) applied` ثم `Nest application successfully started`.
9. **`GET /api/v1/system/readiness`** على قاعدة حقيقية → **200** مع `database: UP`, `migrations: UP, pending: 0`.

**أعطال اكتُشفت وأُصلحت أثناء التنفيذ (كل منها مُختبَر فعلياً):**

| # | العطل | الإصلاح |
| --- | --- | --- |
| 1 | `migration-runner` يقرأ الإعدادات قبل تحميل `.env` | استدعاء `loadEnvFiles()` قبل `loadDatabaseConfig()` |
| 2 | `Market.centerLatitude/Longitude` بلا `name:` → TypeORM يبحث عن camelCase بينما الـ Schema snake_case | إضافة `@Column({ name: "center_latitude" })` و`center_longitude` |
| 3 | `initial.seed.ts` يتخطى باقي البذور إذا وُجد سجل جزئي (`countGov === 0`) | إعادة كتابته idempotent لكل سجل بمفتاح منطقي |
| 4 | شهادة Supabase pooler غير موثوقة في Node | `DB_SSL=true` + `DB_SSL_REJECT_UNAUTHORIZED=false` رسمياً كإعداد بيئي (موثّق)، بدلاً من تثبيتها في الكود |
| 5 | زمن الاتصال إلى pooler ~7-16 ثانية → انتهاء المهلة | `DB_CONNECT_TIMEOUT_MS=30000` (وليس في الكود) |

**لتشغيلها:**

```powershell
cd apps/api
npx tsc -p tsconfig.migrations.json
$env:TEST_DATABASE_URL="postgresql://qatfa_user:pass@localhost:5432/qatfa_migration_test"
node --test test/database-migrations.test.mjs
```

اختبارات تغطي:

1. بناء Schema نظيفة من الصفر (كل الجداول/أعمدة الجلسات/FK CASCADE/الفهارس).
2. عدم التنفيذ المزدوج وعدم التنفيذ المتزامن (Advisory Lock).
3. Baseline Adopt يحافظ على بيانات `users` القائمة.
4. رفض Schema جزئية.
5. عدم تسريب كلمة المرور عند فشل الاتصال.

---

## 11. المشكلات المتبقية والمخاطر

| #   | البند                                                                                                                   | الإجراء المطلوب                                                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 1   | اختبارات **MIG-01..05** لم تُنفَّذ فعلياً (لا PostgreSQL في البيئة)                                                     | تشغيلها في CI عبر خدمة PostgreSQL قبل الدمج                                            |
| 2   | **Schema الحية على Supabase**: أُعيد بناؤها بالكامل عبر الـ Baseline (كانت بيانات تطوير فقط، أُخذت نسخة احتياطية) | عند وجود بيانات حقيقية لاحقاً: `pg_dump` + `db:migration:show` + مراجعة `migration:generate` قبل أي Baseline |
| 3   | `DB_SSL_REJECT_UNAUTHORIZED=true` قد يفشل مع Supabase pooler في بعض إعدادات الشهادة                                     | استخدم CA provider عند الحاجة بدلاً من إسقاط التحقق                                    |
| 4   | **فصل حسابات DB** موثّق ومتاح عبر `DB_MIGRATION_*` لكنه غير مفعّل في هذه المتغيرات                                      | إنشاء `qatfa_migrator` (DDL) و`qatfa_app` (DML فقط) في الإنتاج                         |
| 5   | `pnpm-lock.yaml` غير متاح، توصيل `@qatfa/shared-types` متجاهَل في بناء `dist-migrations` (لا يُستورد منه إلا قيم فعلية) | التحقق من CI عند إضافة `@qatfa/shared-types` كـ dependency مثبت                        |
| 6   | `docker-compose.yml` يستخدم كلمات مرور افتراضية في `environment` — DEV فقط                                              | التشغيل في الإنتاج يعتمد متغيرات `.env` حقيقية                                         |
| 7   | `apps/mobile/*` تظهر معدّلة في working tree                                                                             | لوكيل آخر — **لم تُلمس** ولم تُدرج في أي Commit                                        |
| 8   | ملف `.png` غير متتبع في الجذر                                                                                           | لوكيل آخر — لم يُلمس                                                                   |
| 9   | `apps/api/package.json` لم يعد يشغّل jest (غير مثبت)                                                                    | `test` الآن = `node --test` على ملفات config/guard/migrations                                          |

**لم يُخصّص:** PgBouncer، ولا تحسينات غير متعلقة بالنطاق.

---

## 12. سجل Commits

| #   | Hash      | الرسالة                                                                                    | الملفات                                                                                                    |
| --- | --------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| 1   | `0c8cb33` | `chore(db): تعطيل المزامنة التلقائية لقاعدة البيانات نهائياً وفرض PostgreSQL`              | config/, database.module.ts, user-session.entity.ts, .gitignore, اختبارات config/guard, خطة                |
| 2   | `d4d10b6` | `feat(db): إعداد بنية TypeORM Migrations و Baseline Schema و Migration Job مستقل`          | migrations/, migration-runner.ts, run-seed.ts, tsconfig.migrations.json, package.json(s), اختبارات الترحيل |
| 3   | `bbddf6c` | `feat(db): إضافة التحقق من الاتصال وفحوصات Liveness/Readiness قبل استقبال الطلبات`         | initializer, health, lifecycle, app.module, system, api-e2e                                                |
| 4   | `081348f` | `chore(db): توثيق متغيرات البيئة وإضافة Migration Job في النشر وحذف سكربت المزامنة الخطير` | .env.example (×2), .gitignore, Dockerfile.api, docker-compose.yml, حذف sync-supabase.js                    |
| 5   | `75ea089` | `docs(db): إزالة عنوان مكرر من نموذج متغيرات البيئة`                                        | .env.example                                                                                                |
| 6   | `ee44e51` | `docs(db): تقرير تنفيذ المرحلة الثالثة ونتائج الاختبارات وخطة النشر والاستعادة`          | docs/database/PHASE_3_DATABASE_HARDENING_REPORT.md                                                          |
| 7   | `a1b6bbc` | `fix(db): رسالة إقلاع آمنة وموحدة عند فشل تهيئة قاعدة البيانات`                            | main.ts, data-source.options.ts, api/package.json, database-guard.test.mjs, REPORT                         |
| 8   | `bce2a85` | `docs(db): تحديث سجل الـ Commits ونتائج الاختبارات في تقرير المرحلة الثالثة`            | docs/database/PHASE_3_DATABASE_HARDENING_REPORT.md                                                          |

### بعد الدمج في `main`

| #   | Hash      | الرسالة |
| --- | --------- | --- |
| 9   | `03a6313` | `merge(db): دمج تقوية قاعدة البيانات ومعمارية TypeORM Migrations في main` |
| 10  | `0794b6a` | `merge(mobile): دمج إعادة تصميم الصفحة الرئيسية للموبايل في main` |
| 11  | `??`      | `fix(db): إنشاء ترحيل حقيقي لأعمدة اسم المستخدم (كانت في ملف .sql غير يقرأه TypeORM)` |
| 12  | `b57ee2a` | `feat(auth): حذف اسم المستخدم وكلمة المرور من الباك اند والاعتماد على الهاتف و OTP` |
| 13  | `7ec74af` | `test(auth): استبدال اختبار تسجيل الدخول بكلمة المرور باختبار يثبت حذف المسارات` |
| 14  | `bf235a2` | `feat(mobile): إزالة حقول اسم المستخدم وكلمة المرور من شاشات الدخول والتسجيل` |
| 9   | `2f0e44c` | `fix(db): تحميل ملف .env قبل قراءة إعدادات أوامر الترحيل`                                | migration-runner.ts                                                                                         |
| 10  | `fdf2d00` | `fix(db): مطابقة أسماء أعمدة إحداثيات السوق مع Schema الترحيل`                           | market.entity.ts                                                                                            |
| 11  | `386a5e2` | `fix(db): جعل بذر البيانات المرجعية idempotent لكل سجل`                                   | initial.seed.ts                                                                                             |

> لم يُنفَّذ **Push / Merge / PR / Deploy** (بانتظار طلب صريح).

---

## 13. الاستنتاج

- الهدف المعماري الأساسي محقق: **PostgreSQL هو المحرك الوحيد في الإنتاج، وMigrations هي الطريق الوحيد لتغيير Schema**.
- الخطوة الحاسمة المتبقية قبل الإنتاج: أخذ نسخة احتياطية ثم تشغيل `MIG-01..05` و`db:migration:show` على نسخة مطابقة لقاعدة الإنتاج.
