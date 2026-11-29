# المرحلة الثانية — خطة إدارة جلسات المصادقة الآمنة (Phase 2 – Secure Authentication & Session Management)

الحالة: **مسودة تنفيذ (تمت بعد التحليل العميق للكود الفعلي)**
النطاق: `apps/api` (NestJS) + `apps/mobile` (Flutter) + `apps/admin` (React)
مستند الإنجاز: `docs/security/PHASE_2_SESSION_MANAGEMENT_REPORT.md`

---

## 0. المنهج وتوثيق المهارات المستخدمة

| المهارة / المرجع      | المسار                                                                                      | كيفية الاستخدام                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| تعليمات المشروع       | `AGENTS.md`                                                                                 | ملزم في كل خطوة (`agent.md` غير موجود؛ الملف الفعلي هو `AGENTS.md`).                  |
| API Security Review   | `.security/owasp/playbook/plugins/code-security-skills/skills/api-security-review/SKILL.md` | تحليل API2 Broken Authentication، JWT (خوارزمية/انتهاء)، تخزين الرموز، API5 BFLA.     |
| Web Security Review   | `.../skills/web-security-review/SKILL.md`                                                   | A01/A05/A07/A08/A09 على الـ Backend والـ Admin.                                       |
| Mobile Code Review    | `.../skills/mobile-code-review/SKILL.md`                                                    | MASVS-STORAGE / MASVS-AUTH / MASVS-NETWORK لتخزين الرموز في Flutter.                  |
| Code Review Security  | `.../skills/code-review-security/SKILL.md`                                                  | بوابة مراجعة ما قبل الـ commit (findings مصنفة بالخطورة).                             |
| Flutter Architecture  | `.agents/skills/flutter-apply-architecture-best-practices/SKILL.md`                         | DOMAIN/DATA/UI، Services/Repositories/ViewModels.                                     |
| Dart Unit Tests       | `.agents/skills/dart-add-unit-test/SKILL.md`                                                | تنظيم `test/…_test.dart` و `group/setUp`.                                             |
| Dart Pattern Matching | `.agents/skills/dart-use-pattern-matching/SKILL.md`                                         | معالجة حالات الفشل عبر الأنواع sealed حيث تفيد.                                       |
| Dart Static Analysis  | `.agents/skills/dart-run-static-analysis/SKILL.md`                                          | `dart analyze` قبل الـ commit.                                                        |
| UI/UX Pro Max         | `.agents/skills/ui-ux-pro-max/SKILL.md`                                                     | **لم يُطبَّق**: لا تغيير بصري مطلوب؛ الحالات المعروضة تستخدم البطاقة/الدوار الحاليين. |

ملاحظة تعارض: تعليمات الجلسة تقول «اقرأ `agent.md`» لكن الملف غير موجود؛ اعتمدت `AGENTS.md` (المطابق في المحتوى والنية) بدلاً من إنشاء ملف مواز.

---

## 1. حالة Git والتحليل المسبق (سلامة العمل المتوازي)

- الفرع الحالي: `fix/vercel-pnpm-workspaces` (ليس `main`؛ متتبع `origin`).
- `git status` قبل البدء: **لا توجد أي تعديلات غير ملتزمة تخص المرحلة الأولى (Phase 1)**.
- التعديلات غير الملتزمة الوحيدة (7 ملفات) تعود لك:
  - `apps/mobile/pubspec.yaml` (+`flutter_secure_storage: ^11.2.0`)، `pubspec.lock`، وملفات registrant المولدة (linux/macos/windows).
  - هذه ستُضمَّن في الـ commit الخاص بتخزين الجلسات الآمن في Flutter (تخص المهمة مباشرة), مع عدم إعادتها بأي حال.
- قواعد الالتزام الملتزم بها: `git add <ملف محدد>` فقط، مراجعة `git diff --cached`، لا `reset --hard` ولا `checkout .` ولا `clean -fd`، ولا Push/Merge.
- **مخاطر تداخل متوقعة**: الوكيل الآخر قد يعمل على `auth.service.ts`, `admin.service.ts`, `main.ts`, `.env.example`, `dio_client.dart`. أي تعديل على هذه الملفات سيكون **إضافياً/محدوداً** (سطر أو سطران) مع مراجعة `git diff` قبل كل commit؛ إذا ظهرت تغييرات جديدة من الوكيل في هذه الملفات قبل الـ commit نوقف ونوثق.

---

## 2. وصف النظام الحالي (بعد تتبع فعلي للكود، لا الوثائق)

### 2.1 المسار الحالي

- `AuthService.verifyOtp()` → `jwtService.sign({sub, phoneNumber, fullName, role})`.
- `AuthModule` → `JwtModule.registerAsync(... expiresIn: "30d")` مع `secret = resolveJwtSecret()`.
  - `resolveJwtSecret()` يُنشئ **fallback عشوائي في وقت التشغيل** إذا لم يوجد `JWT_SECRET` — أي أن كل إعادة تشغيل تُبطل كل الرموز، والرمز الدائم 30 يوماً غير واقعي في هذه الحالة.
- `JwtStrategy` (passport-jwt): `secretOrKey` واحد، **لا `algorithms`**، **لا `issuer`**، **لا `audience`**، ثم `validate(payload)` يجلب المستخدم من DB ويتحقق من `isActive`.
- `AdminService.loginAdmin/claimAdmin` → `jwtService.sign(...)` بنفس السر ونفس مدة 30 يوماً.
- لا يوجد Refresh Token، ولا إبطال جلسات، ولا جدول جلسات، ولا `logout` على الخادم.
- لا توجد قيود على `role` في مسار `/auth/otp/verify` (أي مستخدم عن طريق OTP يمكنه المطالبة بدور `SELLER`)، والـ `RolesGuard` يعتمد على `user.role` من DB (جيد).

### 2.2 Flutter

- `AuthSession` (Singleton) يخزن `auth_token` في **`SharedPreferences` العادي** (نص صريح) ويستعيده في `main()`.
- `DioClient` **بلا أي interceptor مصادقة**؛ كل خدمة تضيف `Authorization` يدوياً (مثلاً `FeedbackService`).
- `AuthRepository.verifyOtp()` يحتوي **fallback خطر**: عند `DioException` ينشئ **جلسة وهمية** (`mock_jwt_token_...`) ويحفظها كجلسة حقيقية. هذا سبب مباشر لمشكلة «الرجوع كضيف/جلسة غير حقيقية» وحالة `session persistence`.
- `logout()` يحذف محلياً فقط (`AuthSession.logout()` غير مُنتظَر أصلاً في `profile_view_model.dart`).

### 2.3 React Admin

- `AuthContext` يحفظ `token` و`user` في **الذاكرة فقط** → فقدان الجلسة عند تحديث الصفحة (وهو ما طُلب إصلاحه).
- `api.ts` يحقن `Bearer` من متغير وحدة في الذاكرة؛ لا refresh، لا logout على الخادم.
- `ADMIN_PASSCODE` نص صريح، و`adminPasscodeHash` في الذاكرة، ونقطة `GET /admin/auth/otp-logs` **عامة (`@Public`) وتكشف أكواد OTP** — هذا تداخل أمني مباشر مع المصادقة ويجب معالجته ضمن هذه المرحلة (ليس تعديلاً في ملفات المرحلة الأولى؛ لم يعدّلها الوكيل الآخر).

### 2.4 خريطة الأسئلة الـ13 المطلوبة

| #   | السؤال                                      | الواقع الحالي                                                          |
| --- | ------------------------------------------- | ---------------------------------------------------------------------- |
| 1   | كيف يتم الدخول؟                             | OTP هاتف (Flutter) / passcode (Admin).                                 |
| 2   | أين يُنشأ الـ Access Token؟                 | `AuthService` و`AdminService` عبر `JwtService` (HS256 ضمني افتراضي).   |
| 3   | أين يُخزَّن؟                                | Flutter: `SharedPreferences` صريح. Admin: متغير وحدة في الذاكرة.       |
| 4   | كيف يُرسَل؟                                 | `Authorization: Bearer` يدوياً في كل خدمة.                             |
| 5   | عند الانتهاء؟                               | 401 بلا أي تجديد؛ المستخدم يُطرد.                                      |
| 6   | هل يوجد Refresh Token؟                      | **لا**.                                                                |
| 7   | كيف يُتحقق منه؟                             | غير موجود.                                                             |
| 8   | قابل لإعادة الاستخدام؟                      | لا ينطبق.                                                              |
| 9   | كيف يتم Logout؟                             | حذف محلي فقط (Flutter)، إسقاط متغير الذاكرة (Admin).                   |
| 10  | إبطال على الخادم؟                           | **لا**.                                                                |
| 11  | استعادة الجلسة بعد إعادة التشغيل (Flutter)؟ | نعم لكن من تخزين غير آمن + fallback جلسة وهمية.                        |
| 12  | استعادة جلسة المدير بعد تحديث الصفحة؟       | **لا** (الذاكرة فقط).                                                  |
| 13  | اختلاف بين Flutter وReact؟                  | نعم: سر واحد، مدة 30 يوماً، Nombre transports مختلفة، ولا آليات تجديد. |

---

## 3. المشكلات المكتشفة ومخاطرها

| #   | المشكلة                                                                                  | الخطورة  | الخطر (OWASP)                               |
| --- | ---------------------------------------------------------------------------------------- | -------- | ------------------------------------------- |
| F1  | Access Token صالح 30 يوماً؛ سر واحد للـ Access/Refresh؛ لا إبطال                         | **حرجة** | API2 / A07: سرقة رمز = وصول إداري لمدة شهر. |
| F2  | `resolveJwtSecret` fallback عشوائي → كل restart يُبطل الجلسات أو يُشجّع تثبيت سر ضعيف    | عالية    | A02/A07                                     |
| F3  | عدم التحقق من `algorithm/issuer/audience` في passport-jwt                                | عالية    | JWT (`alg` confusion)                       |
| F4  | لا Refresh Rotation ولا كشف Replay ولا إبطال عائلات                                      | **حرجة** | API2                                        |
| F5  | Flutter يخزن الـ token في `SharedPreferences` الصريح بـ **fallback جلسة وهمية**          | **حرجة** | MASVS-STORAGE / A02                         |
| F6  | لا Interceptor مصادقة/تجديد في Dio                                                       | عالية    | جودة/UX + دورة الجلسة                       |
| F7  | Logout لا يبطل الخادم                                                                    | عالية    | A07                                         |
| F8  | Admin: جلسة في الذاكرة فقط، لا refresh، لا logout خادمي                                  | عالية    | A07                                         |
| F9  | `GET /admin/auth/otp-logs` عام ويعرض أكواد OTP ويستخدمه `OtpMonitorPage`                 | **حرجة** | API2 (credential disclosure)                |
| F10 | `GET /auth/otp-logs` عام ويعرض أكواد OTP                                                 | **حرجة** | API2                                        |
| F11 | CORS `origin:true` + `credentials:true` (غير مطلوب للـ Bearer، وخطر مع الكوكيز)          | متوسطة   | A05                                         |
| F12 | `OtpVerificationScreen/Repository` لا يمنع رفع دور الحساب لـ SELLER عبر OTP لأي مستخدم   | متوسطة   | API5 BFLA (مطلوب استثناء صريح)              |
| F13 | لا إلغاء جلسات عند تغيير المسؤول لكلمة مرور/إبطال حظر مستخدم (يجب ربطه بـ token version) | متوسطة   | A07                                         |

> **ملاحظة توثيقية**: بعض هذه النقاط (F9–F13) تتداخل مع «تصلب أمني» لكنها تشكّل تهديداً مباشراً لسرية/سلامة جلسات المصادقة، لذا تُعالَج في هذه المرحلة مع توضيح ذلك في التقرير.

---

## 4. التصميم المعماري الجديد

### 4.1 مبادئ

1. **Fast JWT Access Token** قصير العمر (افتراضي 15 دقيقة) موقّع بـ `HS256` صريح فقط، مع `iss/aud/jti/sid/typ`.
2. **Opaque Refresh Token** عشوائي 256-bit (base64url) يُخزَّن **Hash فقط** (SHA-256 بملح **Pepper** من البيئة عبر HMAC) في `user_sessions`.
3. **جلسة = عائلة رموز** (`user_sessions` سطر لكل جلسة جهاز). كل Refresh يعمل **Rotation** على نفس السطر: `token_hash := newHash`, `family_version++`, `rotated_at`, `last_used_at`. التحقق من الصيغة `id.secret` لأن السطر يُحدَّد بالـ `id` (UUID) — O(1) index lookup، ولا يفضح سر الجلسة (UUID ليس سراً).
4. **Replay Detection**: كل Refresh يقدّم `refreshToken` + `expected familyVersion` (أو `previous_hash`). إذا تطابق الهاش القديم (`previousTokenHash`) أو كان `familyVersion` المسجَّل > المقدم بمقدار 1 → **إعادة استخدام** → `revoked_at=now, revoke_reason='REUSE_DETECTED'`, `compromised_at`, وإبطال **كل** عائلات المستخدم (`user_id`). إعادة الاستخدام بعد الإبطال نفسه تعامل كـ 401 آمن (والرسالة موحدة).
5. **التزامن**: الواجهات البدائية تعتمد على **عمليات ذرية داخل معاملة واحدة مع قفل سطر (`SELECT … FOR UPDATE`)** داخل `SessionService`, ونطاق `AsyncLocalStorage`/تسلسل داخل العملية الواحدة لمنع تعارض طلبات نفس الجهاز.
6. **Flutter**: Access/Refresh في `flutter_secure_storage` (Keychain/Keystore)، وحالة المستخدم القابلة للعرض في `SharedPreferences` (بيانات غير حساسة فقط). `SessionInterceptor` واحد + Single-Flight Refresh.
7. **Admin**: Access في الذاكرة، Refresh في **HttpOnly + Secure + SameSite=Strict cookie** محدود المسار `/api/v1/auth` (يلغي خطر XSS). لا `localStorage` ولا `sessionStorage`.
8. **عقد API موحد**: `tokenType`, `accessToken`, `accessTokenExpiresIn`, `refreshToken` (للموبايل فقط), `sessionId`, `user`. الاسم الموحّد `accessToken`+`token` alias للتوافق مع العملاء الحاليين (Flutter يقرأ `token` حالياً) — انظر §7.

### 4.2 طبقات الخادم

```
AuthModule
 ├─ SessionModule (جديد)
 │    ├─ UserSession entity
 │    ├─ SessionRepository (عمليات ذرية داخل معاملة)
 │    └─ SessionService (create/rotate/revoke/revokeAll/list, replay handling)
 ├─ TokenService (جديد) ← توقيع/تحقق JWT + سياسات ISS/AUD/ALG/TTL، يحل محل منطق sign المتناثر
 ├─ JwtStrategy ← يتحقق من: alg=HS256, iss, aud, exp, jti, typ=access, sid موجود وغير مبطّل، user active، tokenVersion
 ├─ AuthService (تعديل: verifyOtp يُصدر جلسة كاملة)
 ├─ AuthController (تعديل: + /auth/refresh, /auth/logout, /auth/logout-all, /auth/sessions)
 └─ AdminService/AdminController (تعديل: admin login/claim/refresh/logout عبر نفس Token/Session + cookie adapter)
```

### 4.3 جدول قاعدة البيانات `user_sessions`

```text
id                uuid PK
user_id           uuid NOT NULL (FK users.id, ON DELETE CASCADE)  -- indexed
platform          varchar(16) NOT NULL   ('mobile' | 'admin')
device_id         varchar(128) NULL
device_name       varchar(128) NULL
refresh_token_hash varchar(64) NOT NULL  -- hex sha256(pepper||secret)
previous_token_hash varchar(64) NULL     -- لكشف replay
token_family_id   uuid NOT NULL          -- = id (family root) عمداً واضح للتدقيق
family_version    int  NOT NULL DEFAULT 1
scope             varchar(32) NOT NULL   -- 'user' | 'admin'
ip_hash           varchar(64) NULL       -- تجزئة، لا نخزن IP خام
user_agent        varchar(300) NULL      -- مقتطع
created_at        timestamptz
last_used_at      timestamptz
rotated_at        timestamptz NULL
idle_expires_at   timestamptz NOT NULL   -- يحدَّث مع كل rotation
absolute_expires_at timestamptz NOT NULL -- ثابت من الإنشاء
revoked_at        timestamptz NULL
revoke_reason     varchar(40) NULL       -- LOGOUT | LOGOUT_ALL | REUSE_DETECTED | PASSWORD_RESET | ADMIN_REVOKE | IDLE_TIMEOUT | EXPIRED | ACCOUNT_DISABLED
```

- فهارس: `(user_id, revoked_at)`, `(refresh_token_hash) UNIQUE`, `(absolute_expires_at)`.
- **لا تحفظ** الـ Refresh Token الخام ولا IP خام ولا أي سر في الـ Logs.
- `users` يضاف عمود `token_version int NOT NULL DEFAULT 0` — يزيد عند `isActive=false` أو تغيير الدور الجذري أو إبطال عام، فيُفسد كل Access Tokens القائمة فوراً (قدرة إبطال Access قصير العمر في غياب blocklist ثقيل).

> ملاحظة: المشروع لا يستخدم Migrations ملفية (`synchronize` حسب `DB_SYNC`)، لكن سأضيف migration صريحاً غير مُطبَّق تلقائياً بالمسار المعتاد, لبيئات الإنتاج التي تُغلق `DB_SYNC`، مع توثيق ذلك.

### 4.4 سياسة الـ Tokens (قابلة للضبط بالبيئة)

| المتغير                         | افتراضي                          | ملاحظات                                           |
| ------------------------------- | -------------------------------- | ------------------------------------------------- |
| `JWT_ACCESS_SECRET`             | `JWT_SECRET` (fallback)          | سر مستقل للوصول (الأفضل).                         |
| `JWT_REFRESH_PEPPER`            | `JWT_SECRET` (fallback مع تحذير) | pepper لتجزئة الـ Refresh.                        |
| `JWT_ISSUER`                    | `qatfa-api`                      | يُتحقق منه إلزامياً.                              |
| `JWT_AUDIENCE_MOBILE`           | `qatfa-mobile`                   | يُتحقق منه إلزامياً.                              |
| `JWT_AUDIENCE_ADMIN`            | `qatfa-admin`                    | يُتحقق منه إلزامياً.                              |
| `ACCESS_TOKEN_TTL`              | `15m`                            | يقبل `15m/900s/900`. يرفض > 1h في الإنتاج.        |
| `REFRESH_TOKEN_IDLE_TTL`        | `14d`                            | يُحدَّث عند كل rotation.                          |
| `REFRESH_TOKEN_ABSOLUTE_TTL`    | `30d`                            | ثابت، لا يتجاوز.                                  |
| `ADMIN_REFRESH_ABSOLUTE_TTL`    | `7d`                             | افتراضي لجهاز الإدارة.                            |
| `LEGACY_LONG_LIVED_TOKEN_GRACE` | `false`                          | يقبل `30d` قديماً مؤقتاً لانتقال سريع فقط (موثق). |
| `COOKIE_SECURE`                 | حسب `NODE_ENV`                   | `true` في الإنتاج.                                |

---

## 5. تصميم الـ API Contracts (متطابق مع Flutter وReact)

### 5.1 Mobile (Bearer + body token)

`POST /api/v1/auth/refresh`

```jsonc
// Request
{ "refreshToken": "<uuid>.<secret>" }
// 200
{ "success": true, "data": {
    "tokenType": "Bearer",
    "accessToken": "<jwt>",
    "token": "<jwt>",              // alias توافقي
    "accessTokenExpiresIn": 900,
    "refreshToken": "<uuid>.<secret>",   // جديد دائماً (Rotation)
    "session": { "id": "<uuid>", "platform": "mobile" },
    "user": { "id": "...", "fullName": "...", "role": "CUSTOMER", /*…*/ }
} }
// 401 → { "success": false, "code": "INVALID_REFRESH_TOKEN" | "SESSION_REVOKED" | "SESSION_EXPIRED", ... }
```

`POST /api/v1/auth/logout` (Idempotent — 200 حتى لو مبطلة/غير موجودة)

```jsonc
{ "refreshToken": "<uuid>.<secret>" } → { "success": true, "data": { "revoked": true } }
```

`POST /api/v1/auth/logout-all` (Bearer) → يُبطل كل جلسات المستخدم.
`GET  /api/v1/auth/sessions` (Bearer) → قائمة جلسات نشطة (بلا أسرار).
`POST /api/v1/auth/sessions/:id/revoke` (Bearer) → إبطال جلسة محددة (ملك المستخدم فقط).

`POST /api/v1/auth/verify-otp` (و`/auth/otp/verify`) تُرجع الآن: `user, isNewUser, tokenType, accessToken, token(alias), accessTokenExpiresIn, refreshToken, session`.

### 5.2 Admin (cookie + Bearer access)

`POST /api/v1/admin/auth/login` | `claim` → JSON `{ token, accessToken, user }` + `Set-Cookie: qatfa_admin_rt=...; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth/admin; Max-Age=...`
`POST /api/v1/admin/auth/refresh` (بدون body، يقرأ الكوكي) → `{ accessToken, token, accessTokenExpiresIn, user }` + كوكي مُدوَّر.
`POST /api/v1/admin/auth/logout` → يبطل الخادم + يمسح الكوكي (`Max-Age=0`).
`GET  /api/v1/admin/auth/me` (Bearer) → `{ user }` لجلسة الاستعادة.

> الكوكي يُميَّز عن `Authorization` لأنه **لا يصل إلا لمسارات المصادقة** (`Path`)، فلا يُرسَل مع طلبات الإدارة العادية (حماية CSRF بحد أدنى).

---

## 6. تصميم Flutter

```
lib/data/services/session/
 ├─ secure_session_store.dart   ← flutter_secure_storage (AndroidOptions encryptedSharedPreferences,
 │                                  iOsOptions accessibility=first_unlock_this_device, resetOnError)
 ├─ auth_tokens.dart            ← AuthTokens(accessToken, refreshToken, expiresAt, sessionId)
 ├─ session_manager.dart        ← يقرأ/يكتب/يحذف الرموز، مخزّن بنيوي واحد، لا refresh عند كل شاشة
 └─ token_refresh_coordinator.dart ← Single-Flight + منع الحلقات + تصنيف الأخطاء (terminal vs transient)
lib/data/services/session_interceptor.dart ← onRequest يضيف Bearer (عند الحاجة فقط),
                                              onError 401 → refresh مرة واحدة ثم يعيد الطلب (idempotent أو مع علامة X-Retry),
                                              403 لا يُعامل كـ 401
```

- **تهيئة مركزية** في `main()`: `SessionManager.instance.init()` ثم `AuthSession.init()` يعتمد عليه.
- **استعادة الجلسة**: قراءة آمنة → إن لم يوجد Access أو قارب الانتهاء (<60s) ولا يوجد Refresh → ضيف. إن يوجد Refresh ولا يوجد Access → Refresh **علميًا عند أول طلب** فقط (لا طلب شبكة عند الإقلاع لتفادي بطء/فشل 3G في الشاشة الأولى).
- **حذف الجلسة** عند terminal failure فقط (`INVALID_REFRESH_TOKEN`, `SESSION_REVOKED`, `SESSION_EXPIRED`, 401 بعد refresh) وعند Logout. **لا حذف** عند `SocketException/Timeout/5xx` (تبقى الرموز، وتُعاد المحاولة).
- **Logout**: `POST /auth/logout` مع عنوان **لا يستخدم Interceptor** (client منفصل بدون session interceptor) → محلياً دائماً حذف فوري؛ تقرير يوضح حالة الإبطال البعيد.
- **إزالة fallback الجلسة الوهمية** من `AuthRepository.verifyOtp` (خطأ امني وUX).
- **لا تسريب** الرموز في `LogInterceptor`: تعطيل/تعقيم رؤوس المصادقة في وضع التصحيح.

## 7. تصميم React Admin

- `AuthProvider`: `status: 'initializing' | 'authenticated' | 'unauthenticated'`.
- عند الإقلاع: `POST /admin/auth/refresh` (بـ `credentials: 'include'`) → توكن في الذاكرة + `user`. أثناء `initializing` لا تُعرض أي صفحات إدارة (شاشة تحقق كاملة).
- `apiFetch`: على 401 → محاولة refresh واحدة **Single-Flight** مشتركة (`refreshPromise`)، ثم إعادة الطلب؛ عند فشل الـ refresh → `unauthenticated` + إسقاط الذاكرة. 403 لا يؤدي لـ refresh.
- `logout`: استدعاء الخادم + إسقاط الذاكرة + `queryClient.clear()`.
- **لا تخزين** Access أو Refresh في `localStorage/sessionStorage`.

---

## 8. الملفات المتوقع تعديلها/إنشاؤها

**Backend (جديد)**

- `apps/api/src/database/entities/user-session.entity.ts`
- `apps/api/src/modules/auth/session/session.service.ts`
- `apps/api/src/modules/auth/session/session.module.ts`
- `apps/api/src/modules/auth/token.service.ts`
- `apps/api/src/modules/auth/dto/session.dto.ts`
- `apps/api/src/database/migrations/<ts>-create-user-sessions.ts` (opt-in)
- `apps/api/src/modules/auth/**/*.spec.ts` (tests)

**Backend (تعديل محدود)**

- `auth.service.ts` (verifyOtp → إصدار جلسة), `auth.controller.ts` (+endpoints), `auth.module.ts`, `jwt.strategy.ts`, `admin.service.ts` (login/claim/loginAdmin إصدار جلسة + وكوكيز), `admin.controller.ts` (+refresh/logout/me, تقييد otp-logs), `main.ts` (cookie plugin + CORS مضبوط), `.env.example` (متغيرات جديدة), `database/index.ts` (+entity), `in-memory-database.module.ts` (تسجيل الكيان + uuid).

**Flutter (جديد)**: `session/*.dart`, `session_interceptor.dart`, `tests`.
**Flutter (تعديل)**: `auth_session.dart`, `auth_repository.dart`, `auth_models.dart`, `dio_client.dart`, `main.dart`, `profile_view_model.dart`, `pubspec.yaml` (المكتبة موجودة أصلاً).

**React (جديد)**: لا مكتبات إضافية.
**React (تعديل)**: `AuthContext.tsx`, `services/api.ts`, `App.tsx`.

**Docs**: هذا الملف + `PHASE_2_SESSION_MANAGEMENT_REPORT.md`.

---

## 9. التبعيات المطلوبة

- **لا مكتبة جديدة في الإنتاج**: `crypto` (Node)، `passport-jwt` و`jsonwebtoken` (موجودان عبر Nest)، `@fastify/cookie` **مطلوب** لتأمين Refresh cookie للإدارة. (بديل لا يضيف اعتمادية: `reply.header('Set-Cookie', …)` يدوياً + قراءة الكوكي يدوياً — سأستخدم هذا لتقليل الاعتماديات).
- **اختبارات Backend**: المشروع يعرّف `jest` في `apps/api/package.json` لكنه **غير مثبت**. سأضيف `jest`, `ts-jest`, `@types/jest` كـ `devDependencies` لـ `apps/api` والتثبيت بـ `pnpm install` (آمن غير هدّام). إن تعذر الشبكة، سأستخدم سكربت تحقق ظاهري مستقل (ts-node غير مثبت؛ سأستخدم `tsc` ثم `node`) وأوثق ذلك.
- Flutter: لا تبعيات جديدة (`flutter_secure_storage ^11.2.0` موجودة).

---

## 10. خطة الاختبارات

**Backend (Jest + repositories in-memory)**

1. Access token قصير العمر + `iss/aud/alg` صحيحة، ورموز بمدة > الحد في الإنتاج تُقصّ، `expiresIn` من البيئة.
2. رفض Access منتهي (فارق زمني).
3. Refresh يصدر جلسة واحدة مع hash فقط (لا سر خام في السجل).
4. Rotation يصدر Refresh جديد ويُبطل القديم.
5. رفض إعادة استخدام القديم → `REUSE_DETECTED`.
6. إبطال كل العائلات عند Replay (جلسة أخرى لنفس المستخدم تُبطَل أيضاً).
7. انتهاء `absolute_expires_at` → 401 ولا rotation.
8. Idle timeout.
9. Logout يبطل السطر، وRefresh بعد logout 401.
10. Logout المتكرر Idempotent 200.
11. 10 عمليات refresh متزامنة بنفس الرمز → **بالضبط واحدة تنجح**، والباقي 401 (وإن اعتُبر الباقي replay فلا تُبطِل مجموعة غير معروفة — سياسة: فوز أول معاملة، الباقي `CONCURRENT_REUSE` بلا إبطال أسري إذا كان `rotated_at` ≤ 5s، وإلا replay).
12. جلسة مستخدم آخر لا تُستخدم لعنوانه (كلاهما مرتبط بـ user_id).
13. جلسة Admin لا تُقبل على سطح مستخدم عادي (`scope`).
14. جلسات متعددة للأجهزة تعمل مستقلة.
15. `logout-all` يبطل الجميع.
16. Cookie flags في استجابة Admin (Set-Cookie/HttpOnly/SameSite).

**Flutter (`flutter test`)**

1. حفظ/قراءة/حذف آمن (Mock storage).
2. استعادة جلسة بعد إعادة التشغيل (storage مملوء).
3. 401 → refresh تلقائي + إعادة الطلب مرة واحدة.
4. تحديث الرموز بعد rotation.
5. منع تعدد refresh (Single-Flight).
6. عدم إعادة الطلب > 1.
7. terminal failure → حذف الجلسة.
8. offline/timeout → الإبقاء على الجلسة (transient).
9. logout يحذف الرموز.
10. عدم إنشاء جلسة وهمية عند فشل OTP.
11. عدم ظهور الرموز في الـ logs (اختبار أن sanitizer يعمل).

**React (`tsc --noEmit` + اختبارات منطقية عبر وحدة مستخلصة)**

- سأستخرج منطق الجلسة إلى `session.ts` نقي (قابل للاختبار بدون DOM): `refreshSingleFlight`, `bootstrapSession`, `classifyAuthError`. تُختبر عبر `node --test` أو Jest من الـ API package؟ الأدق: سأكتب اختبارات وحدوية داخل `apps/admin/src/services/__tests__` باستخدام **node's built-in `node:test`** على وحدات TS مُجمعه عبر `tsc` مؤقت (بدون إضافة مكتبات). إن لم يتيسر، سأوثّق ذلك كـ NOT VERIFIED وأشغّل `tsc --noEmit`.

---

## 11. معايير القبول (مطابقة لقائمة المستخدم)

كل ما ورد في «§14 معايير القبول» سيُسجّل في التقرير بصيغة PASS/FAIL/NOT VERIFIED مع الأمر الذي أثبته.

## 12. مصفوفة التبعيات مع المرحلة الأولى

| عنصر                        | المرحلة 1 المحتملة | قرارنا                                                            |
| --------------------------- | ------------------ | ----------------------------------------------------------------- |
| `resolveJwtSecret` fallback | قد يُعدّله الوكيل  | نُبقي السلوك للتوافق، نُضيف طبقة `TokenService` لا تُغيّر التوقيع |
| CORS                        | قد يُصلحه الوكيل   | نعدّله فقط إن لم يكن قد عُدّل بين التحليل والتنفيذ                |
| OTP logs endpoints          | أمني (تكشف OTP)    | نقيّدها هنا مع توضيح أنها تداخل                                   |
| `main.ts`                   | مناط تكامل         | إضافة سطرين فقط (cookie parsing)                                  |
| `.env.example`              | مشترك              | إضافة متغيرات فقط في نهاية الملف                                  |

## 13. ترتيب التنفيذ والـ Commits العربية

1. `feat(auth): إضافة كيان وإدارة جلسات المستخدم مع تجزئة Refresh Token` (C1)
2. `feat(auth): اعتماد Access Token قصير العمر مع تحقق صارم من التوقيع` (C2a)
3. `feat(auth): إضافة تدوير Refresh Token وكشف إعادة الاستخدام` (C2b)
4. `feat(auth): إضافة إبطال الجلسات عند تسجيل الخروج وإدارة الجلسات` (C2c)
5. `feat(admin): ربط تسجيل دخول الإدارة بنظام الجلسات واستعادة الجلسة` (C3)
6. `test(auth): إضافة اختبارات أمان إدارة الجلسات` (C4)
7. `feat(mobile): تفعيل التخزين الآمن وتجديد الجلسة التلقائي` (D)
8. `test(mobile): إضافة اختبارات جلسة التطبيق` (D)
9. `feat(admin): إضافة استعادة جلسة المدير بعد تحديث الصفحة` (E)
10. `docs(security): توثيق خطة وتقرير إدارة الجلسات للمرحلة الثانية` (G)

كل commit يقتصر على ملفات المهمة فقط بعد `git diff --cached`.
