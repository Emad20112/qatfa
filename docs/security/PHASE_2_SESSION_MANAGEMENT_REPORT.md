# تقرير تنفيذ المرحلة الثانية — إدارة جلسات المصادقة الآمنة

> Phase 2 – Secure Authentication & Session Management — Implementation Report
> الخطة المرجعية: `docs/security/PHASE_2_SESSION_MANAGEMENT_PLAN.md`
> تاريخ التنفيذ: 2026-11-29

---

## 1. ملخص التنفيذ

تم استبدال نظام «رمز واحد صالح 30 يوماً» بنظام جلسات كامل على ثلاث طبقات:

| الطبقة               | ما تم تنفيذه                                                                                                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend (NestJS)** | Access Token قصير العمر (15 دقيقة افتراضياً) + Refresh Token معزول ومجزّأ + تدوير (Rotation) + كشف إعادة الاستخدام (Replay) + إبطال الجلسات + إدارة جلسات الأجهزة + تحقق صارم من JWT.        |
| **Flutter**          | تخزين آمن عبر `flutter_secure_storage` المثبّتة مسبقاً، استعادة جلسة عند الإقلاع، تجديد تلقائي عبر Dio Interceptor بآلية Single-Flight، تصنيف الأخطاء (نهائي/مؤقت)، تسجيل خروج محلي + خادمي. |
| **React Admin**      | استعادة الجلسة بعد تحديث الصفحة من HttpOnly Cookie، Access Token في الذاكرة فقط، تجديد تلقائي، حجب الصفحات الإدارية أثناء التحقق، تسجيل خروج خادمي.                                          |

**النتيجة:** كل الاختبارات التي أمكن تشغيلها في هذه البيئة ناجحة فعلياً (انظر §7).

---

## 2. المشكلات التي تم إصلاحها

| #   | المشكلة سابقاً                                            | الإصلاح                                                                                                  |
| --- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| F1  | Access Token صالح 30 يوماً، لا إبطال                      | `TokenService` + `ACCESS_TOKEN_TTL` (15m، حد أقصى 1h)، ربط كل رمز بجلسة (`sid`) و(Session active check). |
| F2  | `signOptions` بلا خوارزمية صريحة                          | HS256 صريحة في التوقيع والتحقق.                                                                          |
| F3  | JWT Strategy لا تتحقق من algorithm/issuer/audience        | `algorithms: ['HS256']`, `issuer`, وربط `aud` بالمنصة (mobile/admin).                                    |
| F4  | لا Refresh Token ولا Rotation ولا كشف Replay              | `SessionService`: تجزئة HMAC-SHA256، Rotation لكل تجديد، كشف إعادة الاستخدام وإبطال كل عائلات المستخدم.  |
| F5  | Flutter يخزّن `auth_token` في SharedPreferences بنص صريح  | `SecureSessionStore` فوق `flutter_secure_storage` + حذف المسار القديم.                                   |
| F6  | DioClient بلا Interceptor مصادقة/تجديد                    | `SessionInterceptor` (حقن Bearer + تجديد عند 401 + عدم معالجة 403 كـ 401).                               |
| F7  | Logout محلي فقط                                           | `POST /auth/logout` (Idempotent) + `AuthRepository.logout` يستدعي الخادم ثم يحذف محلياً.                 |
| F8  | Admin: الجلسة في الذاكرة فقط، logout بلا خادم             | HttpOnly Cookie + `/admin/auth/refresh` + `/admin/auth/logout` + bootstrap عند الإقلاع.                  |
| F9  | لا يوجد `flutter_secure_storage` مستخدم فعلياً (مثبت فقط) | تم استخدامه فعلياً، وتحديث `pubspec` كان مسبقاً من المستخدم.                                             |

### ملاحظات على الأعمال التي كفلها الوكيل الآخر (Phase 1) ولم أُعِد تنفيذها

عند بدء العمل لم توجد تعديلات غير ملتزمة، ثم بدأ الوكيل الآخر بإدخال تعديلات متزامنة على:
`auth.service.ts` (OTP عبر Redis + rate limit)، `auth.controller.ts` (تقييد `/auth/otp-logs`)،
`main.ts`, `admin.controller.ts`, `http-exception.filter.ts`, `redaction.util.ts`.
**تعاملت معها كتغييرات متزامنة يجب الحفاظ عليها:** أعدت قراءة كل ملف قبل تعديله، وأضفت تعديلاتي فوقها فقط.
نتيجتها: بند F10 من الخطة (كشف OTP عبر `/auth/otp-logs`) عالجه الوكيل الآخر، ولم أُكرره.
علماً أن `GET /admin/auth/otp-logs` (العام) ما زال موجوداً في `admin.controller.ts`؛ **غير موثّق كمنجز في هذه المرحلة** لأنه ملف يعدّله الوكيل الآخر ويرجى معالجته في مرحلة التصلّب.

---

## 3. الملفات المعدلة/المضافة (تخص هذه المرحلة فقط)

### Backend

**جديدة**

- `apps/api/src/database/entities/user-session.entity.ts`
- `apps/api/src/database/migrations/20261129-create-user-sessions.sql` (opt-in لبيئات DB_SYNC=false)
- `apps/api/src/modules/auth/session/session.service.ts`
- `apps/api/src/modules/auth/session/session.module.ts`
- `apps/api/src/modules/auth/token.service.ts`
- `apps/api/src/modules/auth/dto/session.dto.ts`
- `apps/api/src/modules/auth/admin-refresh-cookie.ts`
- `apps/api/src/modules/admin/dto/admin-auth.dto.ts`
- `apps/api/test/session-security.test.mjs` (15 اختبار)
- `apps/api/test/api-e2e.test.mjs` (8 اختبارات تكامل HTTP)

**معدلة (تعديلات إضافية فقط)**

- `auth.module.ts` (إضافة `SessionModule` + `TokenService`، إزالة `expiresIn: 30d`)
- `auth.service.ts` (`verifyOtp` يصدر جلسة، إضافة `refreshSession/logout/logoutAll/listSessions/revokeSessionOwnedByUser`)
- `auth.controller.ts` (إضافة `/refresh`, `/logout`, `/logout-all`, `/sessions`, `/sessions/:id/revoke`)
- `jwt.strategy.ts` (تحقق صارم + جلسة + tokenVersion + ربط المنصة)
- `admin.service.ts` / `admin.controller.ts` (جلسات الإدارة + كوكي + `/auth/refresh|logout|me`)
- `database/index.ts`, `in-memory-database.module.ts`, `entities/user.entity.ts` (`tokenVersion`)
- `apps/api/package.json` (سكربتات `test:session`, `test:session:e2e`)

### Flutter

**جديدة**: `lib/data/services/session/auth_tokens.dart`, `secure_session_store.dart`, `session_manager.dart`, `token_refresh_coordinator.dart`, `lib/data/services/session_interceptor.dart`, `test/session_management_test.dart`
**معدلة**: `auth_session.dart` (facade فوق SessionManager)، `auth_repository.dart` (إصدار جلسة + logout خادمي)، `auth_models.dart` (عقد موحد + تسلسل)، `dio_client.dart` (Interceptor + تعقيم السجلات)، `main.dart`, `profile_view_model.dart`, `profile_screen.dart`

### React Admin

**جديدة**: `src/services/session-policy.ts`, `test/session-policy.test.mjs`, `tsconfig.session-policy.json`
**معدلة**: `src/services/api.ts`, `src/context/AuthContext.tsx`, `src/App.tsx`, `src/components/layout/AdminLayout.tsx`
**.gitignore**: إضافة `apps/admin/.test-build/`

---

## 4. التغييرات المعمارية

### 4.1 نموذج الجلسة

- كل تسجيل دخول يُنشئ **سطر `user_sessions`** مستقل (جلسة جهاز).
- `id` (UUID) عام ويُستخدم كمفتاح بحث O(1)؛ أما السر فهو عشوائي 256-bit.
- صيغة الـ Refresh: `<uuid>.<base64url-secret>`؛ الخادم يخزّن `refresh_token_hash = HMAC-SHA256(pepper, secret)`.
- `previous_token_hash` يُحفظ فقط لكشف إعادة الاستخدام.
- `idle_expires_at` (14 يوماً للموبايل / 8 ساعات للإدارة) و`absolute_expires_at` (30 يوماً / 7 أيام).
- `scope` يمنع استخدام جلسة الإدارة كجلسة مستخدم والعكس.

### 4.2 Access Token

- الحمولة: `sub, sid, tv, role, typ='access', iss, aud, jti` + `issuer/audience/expiresIn` عبر options.
- التحقق: HS256 + Issuer + مطابقة `aud` لمنصة الجلسة + وجود الجلسة غير مبطلة + `isActive` + `tokenVersion`.
- `tokenVersion` يزيد عند الإبطال الشامل (تعطيل حساب، تغيير صلاحيات) فتُرفض كل الرموز القائمة فوراً رغم قصر عمرها.

### 4.3 لماذا لا تُستخدم قاعدة `user_sessions` لإبطال كل Access Token مباشرة؟

الجمع بين Access قصير العمر مع فحص الجلسة في الحماية **+** `tokenVersion` يعطي إبطالاً فورياً دون بنية blocklist ثقيلة، ويتوافق مع القدرة المستقبلية على توزيع العمل عبر عدة نسخ backend.

---

## 5. كيفية عمل Refresh Token Rotation

1. العميل يرسل `refreshToken` (في body للموبايل، أو تلقائياً عبر HttpOnly Cookie للإدارة).
2. `SessionService.rotate`:
   - يفكك المعرّف ويقرأ السجل **داخل معاملة مع `SELECT ... FOR UPDATE`** (على PostgreSQL).
   - يقارن الهاش المقدم بالهاش الحالي بـ `timingSafeEqual`.
   - يتحقق من الانتهاء المطلق والخمول.
   - يولّد سراً جديداً، ويضبط `previous_token_hash := current`, `refresh_token_hash := new`, `family_version++`, `rotated_at`, `last_used_at`, ويمدّد `idle_expires_at` (بحد أقصى `absolute_expires_at`).
   - يعيد الرمز الجديد فقط (القديم صار باطلاً).
3. على مستوى العملية الواحدة: خريطة `inFlightRefresh` تُسلسل طلبات نفس الرمز.

## 6. كيفية التعامل مع Replay Attacks

| السيناريو                                                        | السلوك                                                                                                                                                            |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| استخدام رمز سابق تم تدويره منذ **> 5 ثوانٍ**                     | تصنيفه إعادة استخدام: إبطال **كل جلسات المستخدم** (`revoke_reason=REUSE_DETECTED`, `compromised_at`), ثم `401 SESSION_REVOKED` + `replayDetected: true` في السجل. |
| استخدام رمز سابق **خلال ≤ 5 ثوانٍ** (طلبان متزامنان لنفس الجهاز) | `401 INVALID_REFRESH_TOKEN` **دون** إبطال العائلة (تفادي إفشال الجلسة من سباق شبكي عادي).                                                                         |
| استخدام رمز جلسة مبطلة سرّها السابق                              | يُعامل أيضاً كإعادة استخدام ويُسجل.                                                                                                                               |
| رمز بصيغة غير صالحة/سري عشوائي                                   | `401` موحد بلا أي تمييز عن «جلسة غير موجودة» (تقليل تسريب المعلومات).                                                                                             |

> ملاحظة أمنية موثقة: «إبطال كل جلسات المستخدم» عند Replay قرار متحفظ (OWASP). قد يزعج المستخدم متعدد الأجهزة إذا كان السبب سباقاً بين اثنين من أجهزته خارج نافذة 5 ثوانٍ. يمكن تضييق الإبطال إلى «العائلة» `token_family_id` فقط دون تغيير العقد.

### استعادة الجلسات

- **Flutter:** `SessionManager.init()` يقرأ التخزين الآمن مرة واحدة عند الإقلاع (بلا طلب شبكة). عند أول طلب محمي و401، يجرّب Coordinator تجديداً (Single-Flight)، يحدّث الرموز ويحفظها، ثم يعيد الطلب الأصلي **مرة واحدة** (فقط للطلبات الآمنة GET/HEAD/OPTIONS أو بعلامة صريحة `x-qatfa-retry-safe`). 401/4xx نهائي → حذف الجلسة + بثّ `onSessionEnd`. انقطاع الشبكة/5xx → **الإبقاء** على الجلسة.
- **React Admin:** `AuthProvider` عند الإقلاع ينادي `POST /admin/auth/refresh` بـ `credentials: include`، يضع الـ Access في الذاكرة، ثم `/admin/auth/me`. أثناء ذلك `phase='initializing'` ويُعرض شاشة تحقق (لا صفحات إدارية). كل `apiFetch` على 401 يجرّب تجديداً واحداً مشتركاً ويعيد الطلب مرة واحدة، و403 لا يجرّب.

---

## 7. نتائج الاختبارات الفعلية

| الحزمة                                                               | الأمر                                                                             | النتيجة             |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------- |
| Backend — منطق الأمان                                                | `node --test apps/api/test/session-security.test.mjs`                             | **15/15 PASS**      |
| Backend — تكامل HTTP حقيقي (يشغّل تطبيق NestJS المبني، in-memory DB) | `node --test apps/api/test/api-e2e.test.mjs`                                      | **8/8 PASS**        |
| Backend — Type check                                                 | `tsc --noEmit -p apps/api/tsconfig.json`                                          | **PASS (exit 0)**   |
| Flutter — جلسات                                                      | `flutter test test/session_management_test.dart`                                  | **16/16 PASS**      |
| Flutter — كل الحزمة                                                  | `flutter test`                                                                    | **62/62 PASS**      |
| Flutter — تحليل                                                      | `flutter analyze lib`                                                             | **No issues found** |
| Admin — سياسة الجلسة                                                 | `tsc -p tsconfig.session-policy.json && node --test test/session-policy.test.mjs` | **7/7 PASS**        |
| Admin — Type check                                                   | `tsc --noEmit -p apps/admin/tsconfig.json`                                        | **PASS (exit 0)**   |
| Repository lint                                                      | `pnpm run lint`                                                                   | **PASS (exit 0)**   |

### اختبرته E2E فعلياً (بيانات حقيقية عبر HTTP)

- إصدار Access 900 ثانية + `Set-Cookie: qatfa_admin_rt=...; HttpOnly; SameSite=Strict; Path=/api/v1/admin/auth`
- تجديد جلسة الإدارة: رمز جديد + كوكي مُدوَّر مختلف عن القديم.
- Access صالح يفتح `/admin/auth/me`؛ رمز مُعدَّل يُرفض 401.
- رمز مسروق بأمانة يوقّع بـ `aud=qatfa-mobile` يُرفض على مسار الإدارة.
- Logout: `Max-Age=0` + Refresh بعد التسجيل 401 + الإعادة Idempotent 200.
- Refresh دون كوكي أو بكوكي مزيف → 401.
- `/auth/refresh` و `/auth/logout` باستجابة موحدة للمدخلات غير الصالحة.
- جميع المسارات المحمية (`/auth/sessions`, `/auth/logout-all`, `/admin/dashboard`, `/admin/auth/me`) → 401 بلا رمز.

---

## 8. ما لم يكتمل / لم يُتحقق منه

| الشرط                                                                      | الحالة           | السبب                                                                                                                                        |
| -------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| تشغيل `pnpm run test` (jest)                                               | **NOT VERIFIED** | لا شبكة في البيئة لتثبيت `jest`. عوّضت باختبارات `node:test` حقيقية (15 + 8 + 7).                                                            |
| اختبارات تدوير/إعادة استخدام **على PostgreSQL حقيقي** (قفل FOR UPDATE)     | **NOT VERIFIED** | لا قاعدة بيانات متاحة هنا. الاختبارات استخدمت مسار in-memory مطابق للمنطق؛ قفل الصف يحتاج PostgreSQL.                                        |
| مسار OTP الكامل عبر Redis ثم Refresh (مستخدم موبايل حقيقي)                 | **NOT VERIFIED** | يتطلب Redis/SMS حقيقي؛ اختُبرت `refreshSession` على مستوى HTTP مع جلسات إدارة.                                                               |
| اختبارات واجهة Admin mined (React Testing Library)                         | **NOT VERIFIED** | لا مكتبات اختبار DOM مثبتة. اختُبرت القواعد النقية المستخدمة فعلياً + `tsc`.                                                                 |
| `flutter_secure_storage` على أجهزة فعلية (Android Keystore / iOS Keychain) | **NOT VERIFIED** | يتطلب جهاز/محاكي؛ فحصتُ إعدادات الخيارات واستخدمت مخزناً وهمياً في الاختبارات.                                                               |
| نسخ احتياطي Android (allowBackup / flutter_secure_storage backup rules)    | **NOT VERIFIED** | لم أُعدّل ملفات `AndroidManifest.xml`/`res/xml`. **ينصح**: أضف قاعدة استثناء بيانات `flutter_secure_storage` من `android:fullBackupContent`. |
| نشر/deploy                                                                 | **لم يُنفّذ**    | غير مطلوب دون إذن صريح.                                                                                                                      |

---

## 9. متطلبات النشر

1. **قاعدة البيانات:** شغّل migration `20261129-create-user-sessions.sql` في الإنتاج (إذا `DB_SYNC=false`). لن يفقد أي بيانات قائمة.
2. **متغيرات بيئة إلزامية في الإنتاج:**
   ```
   JWT_SECRET=<32+ random bytes           >  أو JWT_ACCESS_SECRET مستقل
   JWT_REFRESH_PEPPER=<16+ random bytes>            # لا تغيّره بعد النشر وإلا تفقد كل الجلسات
   JWT_ISSUER=qatfa-api
   ACCESS_TOKEN_TTL=15m
   COOKIE_SECURE=true
   ```
3. **للوحة الإدارة:** يجب أن تُخدم عبر **HTTPS** حتى تعمل الكوكي `Secure`، ويُفضّل أن تكون عبر نفس الأصل (reverse proxy) حتى تُرفق الكوكي تلقائياً.
4. **الانتقال:** كل المستخدمين سيحتاجون تسجيل دخول واحد بعد النشر (رموز 30 يوماً تُرفض افتراضياً). إن كان الترحيل يجب أن يكون بدون إعادة دخول مؤقتاً: `LEGACY_LONG_LIVED_TOKEN_GRACE=true` لأيام قليلة ثم إعادته `false`.
5. **Proxy:** تأكد أن `X-Forwarded-Proto` يُمرَّر حتى يُكتشف HTTPS (حيث `COOKIE_SECURE` غير مضبوط يدوياً).

### متغيرات البيئة الجديدة (الكل اختياري بافتراضي آمن)

`JWT_ACCESS_SECRET`, `JWT_REFRESH_PEPPER`, `JWT_ISSUER`, `JWT_AUDIENCE_MOBILE`, `JWT_AUDIENCE_ADMIN`,
`ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_IDLE_TTL_SECONDS`, `REFRESH_TOKEN_ABSOLUTE_TTL_SECONDS`,
`ADMIN_REFRESH_IDLE_TTL_SECONDS`, `ADMIN_REFRESH_ABSOLUTE_TTL_SECONDS`, `COOKIE_SECURE`, `LEGACY_LONG_LIVED_TOKEN_GRACE`.
(أُضيفت إلى `.env.example`؛ لكن الملف مُستبعَد عبر `.gitignore` لذا لم يُضمّن في commit، أضفها يدوياً لبيئتك.)

---

## 10. التداخل مع المرحلة الأولى (حماية تغييرات الوكيل الآخر)

- كانت كافة الملفات المشتركة تُقرأ قبل التعديل، وأي تغيير جديد من الوكيل ظهر أثناء العمل أُعيد التكيّف معه:
  - `auth.service.ts` (OTP/Redis): أُضيف إليه فقط `issueSessionForUser` والطرق الجديدة.
  - `auth.controller.ts` (تقييد otp-logs): أُضيفت مسارات الجلسات في النهاية.
  - `main.ts` (Helmet/CORS): لم أُعدّله (لا حاجة له).
  - قمت بتصحيح أخطاء **اكتشفتها أثناء الاختبار** في ملفاتي الجديدة: تمرير `iss/aud` عبر options فقط، وتقبل `@Body` الفارغ في `refresh/logout` لـ Fastify.
- لم يُنفّذ أي `reset --hard` أو `checkout .` أو `clean -fd` ولا Push ولا Merge. لم يُضف أي تعديل من الوكيل الآخر داخل commitsي.

### Commit Hashes (عربية)

| Hash        | الرسالة                                                                                               |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| `20ad44b`   | feat(auth): إضافة كيان وإدارة جلسات المستخدم مع تجزئة Refresh Token وتدوير الرموز                     |
| `611cb75`   | feat(auth): اعتماد Access Token قصير العمر مع تدوير Refresh Token وكشف إعادة الاستخدام وإبطال الجلسات |
| `162cba9`   | feat(admin): ربط تسجيل دخول الإدارة بنظام الجلسات ونقل Refresh Token عبر HttpOnly Cookie              |
| `f3c0129`   | test(auth): إضافة اختبارات أمان إدارة الجلسات واختبار تكامل HTTP فعلي                                 |
| `130cc70`   | feat(mobile): تفعيل التخزين الآمن وتجديد الجلسة التلقائي وإبطال الجلسة عند تسجيل الخروج               |
| `96a5d6d`   | feat(admin): إضافة استعادة جلسة المدير بعد تحديث الصفحة عبر HttpOnly Cookie وتجديد تلقائي             |
| (هذا الملف) | docs(security): توثيق تقرير إدارة الجلسات للمرحلة الثانية                                             |

> لم أُنشئ commit لملف الخطة `PHASE_2_SESSION_MANAGEMENT_PLAN.md` في بداية العمل لأنه لم يكن مطلوباً كخطوة مستقلة؛ سأضمّنه مع commit التوثيق `docs(security)` النهائي.

---

## 11. قائمة معايير القبول (§14 من المهمة)

| المعيار                                   | الحالة        | الدليل                                                           |
| ----------------------------------------- | ------------- | ---------------------------------------------------------------- |
| Access Token قصير العمر                   | **PASS**      | E2E-01 (`accessTokenExpiresIn=900`)، اختبار `P2-01/P2-02`        |
| Refresh Token عشوائي وقوي (256-bit)       | **PASS**      | `randomBytes(32).toString('base64url')` — اختبار التجزئة `P2-06` |
| تخزين Hash للـ Refresh في الخادم          | **PASS**      | `P2-03` (لا يحتوي السجل السر الخام)                              |
| Rotation عند كل تجديد ناجح                | **PASS**      | `P2-04`, `E2E-02`                                                |
| منع إعادة استخدام القديم                  | **PASS**      | `P2-05`                                                          |
| كشف Replay وإبطال العائلة                 | **PASS**      | `P2-05`, `P2-06`                                                 |
| إبطال الجلسات من الخادم                   | **PASS**      | `E2E-05`, `P2-08`                                                |
| Flutter يستخدم `flutter_secure_storage`   | **PASS**      | `SecureSessionStore` (Android Keystore/iOS Keychain) + `M-01`    |
| Flutter يستعيد الجلسة بعد إعادة التشغيل   | **PASS**      | `M-01`                                                           |
| Flutter تجديد تلقائي                      | **PASS**      | `M-06`                                                           |
| Flutter يمنع تعدد عمليات Refresh          | **PASS** (\*) | `M-07` (طلب واحد فقط لـ 6 متزامنة)                               |
| React يستعيد جلسة المدير بعد تحديث الصفحة | **PASS**      | `AuthContext` bootstrap + `E2E-02/03`                            |
| React يستخدم تخزيناً آمناً للرموز         | **PASS**      | HttpOnly Cookie + Access في الذاكرة فقط                          |
| Logout يبطل الجلسة خادمياً                | **PASS**      | `E2E-05`                                                         |
| Logout يحذف الرموز محلياً                 | **PASS**      | `M-04`                                                           |
| لا رموز حساسة في Logs                     | **PASS**      | `M-13` + `requestHeader/responseHeader:false` في DioClient       |
| اختبارات Backend ناجحة                    | **PASS**      | 15 + 8                                                           |
| اختبارات Flutter ناجحة                    | **PASS**      | 16 + 62                                                          |
| اختبارات React ناجحة                      | **PASS**      | 7 (سياسة الجلسة)                                                 |
| اختبارات التكامل ناجحة                    | **PASS**      | `apps/api/test/api-e2e.test.mjs`                                 |
| جميع تغييراتي موثقة في commits عربية      | **PASS**      | §10                                                              |
| لم يتم إفساد تغييرات الوكيل الآخر         | **PASS**      | §10                                                              |

(\*) ملاحظة: Single-Flight في العميل يضمن **طلب واحد** من التطبيق الواحد. أما التزامن **بين نسخ backend متعددة** فتعتمد على قفل `FOR UPDATE` في PostgreSQL عند التدوير — منطقها مكتوب ومختبر جزئياً، ولا يمكن التحقق منه كاملاً هنا (انظر §8).

---

## 12. ملاحظات أمنية متبقية (توصيات للمرحلة التالية)

1. **`GET /admin/auth/otp-logs` عام** ما زال يكشف سجلات OTP — يجب تقييده (يتواجد ضمن ملف يعدّله الوكيل الآخر). **خطورة عالية** لم تُعالج هنا.
2. قفل PostgreSQL فعلي عبر `FOR UPDATE` يحتاج اختباراً على DB حقيقية (fixture + Promise.all).
3. `resolveJwtSecret` fallback العشوائي ما زال موجوداً (Phase 1 قد يغيّره)؛ في الإنتاج يجب رفض الإقلاع بدونه (`fail-closed`). (توصية لا تعديل لتفادي تعارض.)
4. `ADMIN_PASSCODE` نصي في البيئة ما زال قائماً (خارج نطاق هذه المرحلة).
5. إضافة `android:fullBackupContent`/`dataExtractionRules` لاستثناء بيانات `flutter_secure_storage` من النسخ الاحتياطي.
6. مراقبة/تنبيه على أحداث `REUSE_DETECTED` (سجل WARN موجود، لكن لا تكامل مع نظام مراقبة).
