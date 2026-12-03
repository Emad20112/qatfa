# تقرير التحصين الأمني — المرحلة الأولى (P0 Critical)

**المشروع:** منصة قطفة (Qatfa)
**التاريخ:** 2026-11-29
**الحالة:** ✅ مكتمل — جميع الثغرات الحرجة (P0) تم معالجتها

---

## أ. الملخص التنفيذي

تم تنفيذ المرحلة الأولى من التحصين الأمني لمنصة قطفة، والتي شملت معالجة **6 ثغرات حرجة (P0)** في نظام المصادقة عبر الخادم (NestJS) وتطبيق الموبايل (Flutter). تضمنت الإصلاحات:

- إغلاق مسارات OTP العامة وحمايتها بالمصادقة والتفويض
- إزالة رمز الاختبار الثابت `123456` من منطق المصادقة
- استبدال `Math.random()` بمولد عشوائي تشفيري (CSPRNG)
- تخزين OTP كـ HMAC-SHA256 بدلاً من النص الصريح
- منع تسريب OTP والتوكنات في السجلات
- تنفيذ Rate Limiting موزع عبر Redis
- إزالة المصادقة الوهمية من تطبيق Flutter عند فشل الشبكة

---

## ب. الثغرات المُعالَجة

| الرمز | الوصف | الخطورة | الحالة |
|-------|-------|---------|--------|
| P0-01 | مسارات OTP عامة بدون مصادقة | حرج | ✅ تم الإصلاح |
| P0-02 | رمز اختبار ثابت `123456` يسمح بتجاوز المصادقة | حرج | ✅ تم الإصلاح |
| P0-03 | استخدام `Math.random()` لتوليد OTP وتخزينه كنص صريح | حرج | ✅ تم الإصلاح |
| P0-04 | تسريب OTP والتوكنات في سجلات النظام | حرج | ✅ تم الإصلاح |
| P0-05 | Rate Limiting يعتمد على ذاكرة التطبيق فقط | حرج | ✅ تم الإصلاح |
| P0-06 | مصادقة وهمية في Flutter عند فشل الشبكة | حرج | ✅ تم الإصلاح |

---

## ج. تفاصيل التغييرات المعمارية

### 1. نظام OTP المُحصَّن (Backend)

**الملف:** `apps/api/src/modules/auth/auth.service.ts`

- **توليد CSPRNG:** استبدال `Math.random()` بـ `crypto.randomInt(100000, 1000000)` لضمان عشوائية تشفيرية
- **تخزين HMAC:** OTP يُخزَن كـ `HMAC-SHA256(OTP_HMAC_SECRET, phone:code)` في Redis بدلاً من نص صريح
- **مقارنة آمنة زمنياً:** استخدام `crypto.timingSafeEqual()` لمنع هجمات التوقيت
- **إبطال فوري:** الرمز يُحذف من Redis فور الاستخدام الناجح (Single-Use Invalidation)
- **حماية من التخمين:** إتلاف الرمز بعد 5 محاولات فاشلة
- **إزالة 123456:** لا وجود لأي رمز ثابت أو مسار بديل للتحقق
- **حذف demoOtp:** لم يعد الخادم يُرجع أي رمز تجريبي في الاستجابة

### 2. آلية الحجب المركزية (Redaction Utility)

**الملف الجديد:** `apps/api/src/common/utils/redaction.util.ts`

- `maskPhoneNumber()` — إخفاء جزئي لأرقام الهواتف (+967771\*\*\*4567)
- `redactSensitiveData()` — حجب عميق تلقائي للمفاتيح الحساسة:
  - `otp`, `code`, `token`, `password`, `secret`, `passcode`, `refreshToken`, `accessToken`
  - أرقام الهواتف تُخفى جزئياً

### 3. تأمين مرشح الاستثناءات

**الملف:** `apps/api/src/common/filters/http-exception.filter.ts`

- تنقية بيانات الخطأ قبل التسجيل عبر `redactSensitiveData()`
- تجريد معاملات الاستعلام (Query Params) من عناوين URL في السجلات

### 4. Rate Limiting الموزع عبر Redis

**الملف:** `apps/api/src/common/redis/redis.service.ts`

- **عمليات ذرية:** Lua Script لضمان ذرية العداد في Redis
- **حدود مستقلة:**
  - 3 طلبات OTP / 10 دقائق لكل رقم هاتف
  - 10 طلبات / ساعة لكل عنوان IP
  - مهلة 60 ثانية بين الطلبات (Cooldown)
  - 5 محاولات تحقق كحد أقصى لكل رمز
- **سياسة Fail-Closed:** رفض الطلبات الحساسة عند تعطل Redis
- **مخزن احتياطي:** In-Memory fallback لبيئة الاختبارات فقط
- **TTL تلقائي:** انتهاء العدادات تلقائياً

### 5. حماية مسارات OTP Logs

**الملفات:**
- `apps/api/src/modules/auth/auth.controller.ts`
- `apps/api/src/modules/admin/admin.controller.ts`

- إزالة `@Public()` من جميع مسارات OTP Logs
- إضافة `@UseGuards(AuthGuard("jwt"), RolesGuard)` و `@Roles(UserRole.ADMIN)`
- حجب رموز OTP الفعلية (تظهر كـ `******`) حتى للمشرفين
- إخفاء جزئي لأرقام الهواتف في السجلات

### 6. تأمين Trusted Proxy

**الملف:** `apps/api/src/main.ts`

- إضافة دعم متغير `TRUST_PROXY` لضبط `trustProxy` في Fastify
- منع الاعتماد على عناوين IP مزورة من Headers غير موثوقة

### 7. إزالة المصادقة الوهمية (Flutter)

**الملف:** `apps/mobile/lib/data/repositories/auth_repository.dart`

- **إزالة كاملة** لجميع حالات Mock Auth / Fake User / Fake Token
- استثناءات مهيكلة: `NetworkException`, `RequestTimeoutException`, `RateLimitException`, `InvalidOtpException`, `ServerException`, `MalformedApiResponseException`
- `verifyOtp()` يتحقق من صحة `token` و `user.id` قبل حفظ الجلسة
- لا يتم استدعاء `AuthSession.setAuthenticated()` أبداً عند الفشل

### 8. تحديث لوحة الإدارة

**الملف:** `apps/admin/src/services/api.ts`

- تصحيح مسار API من `/admin/auth/otp-logs` إلى `/admin/otp-logs`

---

## د. اختبارات الأمان

### اختبارات الخادم (Backend)

| # | الاختبار | الحالة |
|---|---------|--------|
| 1 | P0-01.1: استجابة requestOtp لا تُرجع demoOtp أو أي رمز صريح | ✅ نجح |
| 2 | P0-01.2: سجلات getOtpLogs تحجب الرمز وتخفي الهاتف جزئياً | ✅ نجح |
| 3 | P0-01.3: مسار /auth/otp-logs محمي بحراس المصادقة والصلاحيات الإدارية | ✅ نجح |
| 4 | P0-01.4: مسار /admin/otp-logs و /admin/auth/otp-logs محميان | ✅ نجح |
| 5 | P0-02.1: رفض 123456 بدون طلب OTP سارٍ | ✅ نجح |
| 6 | P0-02.2: رفض 123456 عند وجود رمز حقيقي مختلف | ✅ نجح |
| 7 | P0-03.1: توليد OTP مكون من 6 أرقام تشفيرية عشوائية | ✅ نجح |
| 8 | P0-03.2: تخزين OTP كـ HMAC وليس نصاً صريحاً | ✅ نجح |
| 9 | P0-03.3: إبطال الرمز فوراً بعد الاستخدام الأول | ✅ نجح |
| 10 | P0-03.4: إتلاف الرمز بعد 5 محاولات فاشلة | ✅ نجح |
| 11 | P0-04.1: maskPhoneNumber يخفي أرقام الهواتف | ✅ نجح |
| 12 | P0-04.2: redactSensitiveData يحجب البيانات الحساسة | ✅ نجح |
| 13 | P0-05.1: Cooldown 60 ثانية بين الطلبات | ✅ نجح |
| 14 | P0-05.2: حد 3 طلبات / 10 دقائق لكل رقم هاتف | ✅ نجح |
| 15 | P0-05.3: حد 10 طلبات / ساعة لكل عنوان IP | ✅ نجح |
| 16 | P0-05.4: السلوك الذري للـ Rate Limiting | ✅ نجح |

**ملف الاختبارات:** `apps/api/test/phase1-security-hardening.test.mjs`
**النتيجة:** 16/16 ✅

### اختبارات الموبايل (Flutter)

**ملف الاختبارات:** `apps/mobile/test/auth_security_hardening_test.dart`

| # | الاختبار | الحالة |
|---|---------|--------|
| 1 | رفض المصادقة عند خطأ الشبكة وعدم إنشاء جلسة وهمية | ✅ نجح |
| 2 | رفض المصادقة عند انتهاء مهلة الطلب | ✅ نجح |
| 3 | معالجة HTTP 429 كـ RateLimitException | ✅ نجح |
| 4 | معالجة HTTP 401 كـ InvalidOtpException | ✅ نجح |
| 5 | معالجة HTTP 500 كـ ServerException | ✅ نجح |
| 6 | رفض الاستجابة المشوهة بدون token أو user | ✅ نجح |
| 7 | النجاح فقط مع استجابة صحيحة ومكتملة | ✅ نجح |
| 8 | ViewModel يعرض رسالة خطأ شبكة واضحة | ✅ نجح |
| 9 | ViewModel يعرض رسالة Rate Limit واضحة | ✅ نجح |
| 10 | ViewModel يعرض رسالة OTP غير صحيح واضحة | ✅ نجح |

**النتيجة:** جميع اختبارات Flutter نجحت (46/46 شاملة اختبارات المشروع السابقة)

---

## هـ. فحوصات التحقق النهائية

| الفحص | النتيجة |
|-------|---------|
| `pnpm run lint` (TypeScript تحقق الأنواع) | ✅ نجح |
| `pnpm --dir apps/api build` (NestJS Build) | ✅ نجح |
| `flutter analyze` (Dart تحليل ثابت) | ✅ لا توجد مشكلات في ملفات التحصين |
| `flutter test` (جميع اختبارات Flutter) | ✅ نجح |
| `node --test phase1-security-hardening.test.mjs` | ✅ 16/16 |
| `node --test session-security.test.mjs` | ✅ 15/15 |
| بحث عن `123456` في كود المصادقة | ✅ لا يوجد (فقط في تعليق) |
| بحث عن `Math.random` في كود المصادقة | ✅ لا يوجد |
| بحث عن `demoOtp` في كود الخادم | ✅ لا يوجد |
| بحث عن `@Public` على مسارات OTP Logs | ✅ لا يوجد |

---

## و. متغيرات البيئة المطلوبة

| المتغير | الوصف | مثال |
|---------|-------|------|
| `OTP_HMAC_SECRET` | مفتاح HMAC لتشفير رموز OTP (32+ حرف) | `يجب توليده عشوائياً` |
| `TRUST_PROXY` | عناوين الوكيل الموثوقة لاستخراج IP الحقيقي | `loopback` أو `127.0.0.1` |
| `ADMIN_PASSCODE` | رمز دخول لوحة الإدارة (يجب تغييره) | `يجب تغييره من القيمة الافتراضية` |
| `JWT_SECRET` | مفتاح توقيع JWT (32+ حرف) | `يجب توليده عشوائياً` |
| `UPSTASH_REDIS_REST_URL` | رابط REST لقاعدة Upstash Redis | `https://<db>.upstash.io` |
| `UPSTASH_REDIS_REST_TOKEN` | توكن REST لـ Upstash (سر) | `يُنسخ من وحدة تحكم Upstash` |

---

## ز. متطلبات النشر

> [!IMPORTANT]
> يجب تنفيذ الخطوات التالية قبل نشر هذه التغييرات في بيئة الإنتاج:

1. **Upstash Redis:** يجب ضبط `UPSTASH_REDIS_REST_URL` و `UPSTASH_REDIS_REST_TOKEN` — Rate Limiting وجلسات OTP تعتمد عليهما (Upstash REST بلا اتصال دائم، مناسب لـ Vercel Serverless)
2. **OTP_HMAC_SECRET:** يجب توليد مفتاح HMAC عشوائي قوي (32 حرف على الأقل) وإضافته لمتغيرات البيئة
3. **ADMIN_PASSCODE:** يجب تغييره من القيمة الافتراضية
4. **TRUST_PROXY:** يجب ضبطه وفقاً لبنية الوكيل (Reverse Proxy) المستخدمة
5. **مراقبة Redis:** فحص `/system/readiness` يُظهر حالة `redis` (UP/DOWN/DISABLED) — عند تعطله تُرفض طلبات OTP (Fail-Closed)
6. **مقدم خدمة SMS:** يجب ربط مقدم خدمة SMS فعلي لإرسال رموز OTP (حالياً لا يتم إرسال فعلي)

---

## ح. معايير القبول

| المعيار | الحالة |
|---------|--------|
| لا توجد مسارات عامة تكشف سجلات OTP | ✅ نجح |
| لا يوجد رمز ثابت (123456) يمكن استخدامه للدخول | ✅ نجح |
| OTP يُولَّد بمولد عشوائي تشفيري (CSPRNG) | ✅ نجح |
| OTP يُخزَّن كـ HMAC وليس نصاً صريحاً | ✅ نجح |
| لا يظهر OTP أو Token في السجلات | ✅ نجح |
| Rate Limiting موزع عبر Redis وليس ذاكرة التطبيق فقط | ✅ نجح |
| لا توجد مصادقة وهمية عند فشل الشبكة في Flutter | ✅ نجح |
| لا يتم إنشاء مستخدم/توكن وهمي عند الفشل | ✅ نجح |
| اختبارات الخادم الأمنية تنجح بالكامل | ✅ 16/16 |
| اختبارات Flutter تنجح بالكامل | ✅ 46/46 |
| لا توجد أخطاء تحليل ثابت جديدة في ملفات التحصين | ✅ نجح |
| الخطة والتقرير موثقان | ✅ نجح |

---

## ط. ملاحظات ومتابعة

### ملاحظات تشغيلية
1. **صفحة مراقبة OTP في لوحة الإدارة:** زر "نسخ الرمز" في `OtpMonitorPage.tsx` يظهر رمز `******` المحجوب — يُفضل إخفاء الزر أو تعديل سلوكه (تجميلي وليس أمني)
2. **FakeAuthRepository في الاختبارات:** ملف `auth_flow_test.dart` يحتوي على `FakeAuthRepository` يُرجع `demoOtp: '654321'` — هذا كود اختبار فقط ومعزول عن الإنتاج
3. **بيانات بذرية:** `admin.service.ts` السطر 255 يحتوي على رقم هاتف ثابت `+967770123456` — بيانات بذرية وليست ثغرة أمنية

### متطلبات المراحل القادمة (خارج نطاق المرحلة الأولى)
- P1: تشفير حقول الهاتف في قاعدة البيانات
- P1: مراجعة سياسات RLS في Supabase/PostgreSQL
- P1: تنفيذ Audit Log مركزي
- P2: مراجعة أمنية لتدفق الدفع
- P2: تنفيذ CSP headers
- P2: مراجعة أمان التحميلات (File Upload)

---

## ي. الملفات المُعدَّلة والمُضافة

### ملفات مُعدَّلة
| الملف | التغيير |
|-------|---------|
| `apps/api/src/modules/auth/auth.service.ts` | إعادة كتابة شاملة: CSPRNG + HMAC + Rate Limiting + إزالة 123456 |
| `apps/api/src/modules/auth/auth.controller.ts` | حماية مسار OTP Logs + تمرير IP |
| `apps/api/src/modules/admin/admin.controller.ts` | إزالة @Public من مسارات OTP Logs |
| `apps/api/src/common/redis/redis.service.ts` | Rate Limiting ذري + setWithTtl + getWithTtl |
| `apps/api/src/common/filters/http-exception.filter.ts` | تنقية بيانات الخطأ قبل التسجيل |
| `apps/api/src/main.ts` | دعم TRUST_PROXY |
| `apps/admin/src/services/api.ts` | تصحيح مسار OTP Logs API |
| `apps/mobile/lib/data/repositories/auth_repository.dart` | إزالة المصادقة الوهمية + استثناءات مهيكلة |
| `.env.example` | إضافة OTP_HMAC_SECRET + TRUST_PROXY + تحديث ADMIN_PASSCODE |

### ملفات جديدة
| الملف | الوصف |
|-------|-------|
| `apps/api/src/common/utils/redaction.util.ts` | آلية حجب مركزية للبيانات الحساسة |
| `apps/api/test/phase1-security-hardening.test.mjs` | 16 اختبار أمني للخادم |
| `apps/mobile/test/auth_security_hardening_test.dart` | 10 اختبارات أمنية للموبايل |
| `docs/security/PHASE_1_SECURITY_HARDENING_PLAN.md` | خطة التحصين الأمني |
| `docs/security/PHASE_1_SECURITY_HARDENING_REPORT.md` | هذا التقرير |
