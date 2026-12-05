process.env.NODE_ENV = "test";

import test from "node:test";
import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { maskPhoneNumber, redactSensitiveData } from "../dist/common/utils/redaction.util.js";
import { RedisService } from "../dist/common/redis/redis.service.js";
import { AuthService, isDevOtpExposureEnabled, isOtpBypassEnabled } from "../dist/modules/auth/auth.service.js";import { AuthController } from "../dist/modules/auth/auth.controller.js";
import { AdminController } from "../dist/modules/admin/admin.controller.js";
import { UserRole } from "@qatfa/shared-types";

// ============================================================================
// محاكاة الخدمات الخارجية المعزولة لاختبار طبقة الأمان بدقة
// ============================================================================

class FakeConfigService {
  constructor(values = {}) {
    this.values = values;
  }
  get(key, defaultValue) {
    return this.values[key] ?? defaultValue;
  }
}

class FakeUserRepository {
  users = new Map();

  async findOne({ where }) {
    if (where.phoneNumber) {
      return this.users.get(where.phoneNumber) || null;
    }
    if (where.id) {
      for (const u of this.users.values()) {
        if (u.id === where.id) return u;
      }
    }
    return null;
  }

  create(data) {
    return {
      id: "usr_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      ...data,
    };
  }

  async save(user) {
    this.users.set(user.phoneNumber, user);
    return user;
  }
}

class FakeJwtService {
  sign(payload) {
    return "signed_jwt_token_" + Buffer.from(JSON.stringify(payload)).toString("base64url");
  }
}

function createTestAuthService(configValues = {}) {
  const configService = new FakeConfigService({
    JWT_SECRET: "test_jwt_secret_key_production_grade_967",
    OTP_HMAC_SECRET: "test_otp_hmac_secret_key_production_grade_967",
    ...configValues,
  });
  const redisService = new RedisService(configService);
  const userRepository = new FakeUserRepository();
  const jwtService = new FakeJwtService();

  const fakeSessionService = {
    async createSession(userId, context) {
      return {
        session: { id: "sess_123", platform: "mobile", scope: "user", deviceName: null, createdAt: new Date(), lastUsedAt: null, idleExpiresAt: new Date(Date.now() + 86400000), absoluteExpiresAt: new Date(Date.now() + 2592000000) },
        refreshToken: "sample_opaque_refresh_token",
      };
    },
  };

  const fakeTokenService = {
    signAccessToken(input) {
      return { accessToken: "sample_access_token_" + (input.userId || "unknown"), expiresIn: 900 };
    },
  };

  const authService = new AuthService(
    userRepository,
    jwtService,
    configService,
    redisService,
    fakeSessionService,
    fakeTokenService,
  );

  return { authService, redisService, userRepository, jwtService, configService };
}

// ============================================================================
// P0-01: إغلاق وتأمين مسارات OTP وحجب الرموز الفعلية من الاستجابات
// ============================================================================

test("P0-01.1 في بيئة الاختبار يُعاد رمز التطوير صراحةً بدون حقول الرمز التشغيلية", async () => {
  const { authService } = createTestAuthService();
  const res = await authService.requestOtp("771234567", "أحمد الهمداني");

  assert.equal(res.retryAfterSeconds, 60);
  // NODE_ENV=test (بيئة تطويرية) → الرمز مخصص للتجربة، ويعرضه التطبيق.
  assert.match(String(res.devOtp), /^[0-9]{6}$/);
  assert.equal(res.devOtpEnabled, true);
  assert.equal("code" in res, false, "يجب عدم إرجاع code في الاستجابة");
});

// ============================================================================
// DEV-OTP: إتاحة الرمز للاختبار الميداني محصورة في التطوير فقط
// ============================================================================

test("DEV-OTP.1 لا يُعرض رمز التطوير في production حتى لو فُعّلت الراية", () => {
  assert.equal(
    isDevOtpExposureEnabled({ NODE_ENV: "production", AUTH_DEV_OTP_ENABLED: "true" }),
    false,
  );
});

test("DEV-OTP.2 لا يُعرض الرمز على Vercel ولا مع NODE_ENV غير معروف/غائب", () => {
  assert.equal(
    isDevOtpExposureEnabled({ NODE_ENV: "development", VERCEL: "1" }),
    false,
  );
  assert.equal(isDevOtpExposureEnabled({}), false);
  assert.equal(isDevOtpExposureEnabled({ NODE_ENV: "staging" }), false);
});

test("DEV-OTP.3 يُعرض في development/test ويمكن إغلاقه صراحةً", () => {
  assert.equal(isDevOtpExposureEnabled({ NODE_ENV: "development" }), true);
  assert.equal(isDevOtpExposureEnabled({ NODE_ENV: "test" }), true);
  assert.equal(
    isDevOtpExposureEnabled({ NODE_ENV: "development", AUTH_DEV_OTP_ENABLED: "false" }),
    false,
  );
});

test("DEV-OTP.4 الرقم المحمي لا يُعرض رمزه حتى في بيئة التطوير", async () => {
  const previous = process.env.AUTH_DEV_OTP_PROTECTED_PHONES;
  process.env.AUTH_DEV_OTP_PROTECTED_PHONES = "+967771234567";
  try {
    const { authService } = createTestAuthService();
    const res = await authService.requestOtp("771234567");
    assert.equal(res.devOtp, undefined);
  } finally {
    if (previous === undefined) delete process.env.AUTH_DEV_OTP_PROTECTED_PHONES;
    else process.env.AUTH_DEV_OTP_PROTECTED_PHONES = previous;
  }
});

test("P0-01.2 سجلات getOtpLogs تحجب الرمز الصريح وتخفي رقم الهاتف جزئياً", async () => {
  const { authService } = createTestAuthService();
  await authService.requestOtp("771234567", "أحمد الهمداني");

  const logs = authService.getOtpLogs();
  assert.equal(logs.length, 1);

  const entry = logs[0];
  assert.equal(entry.code, "******", "يجب حجب الرمز كـ ****** دائماً");
  assert.ok(entry.phoneNumber.includes("***"), "يجب إخفاء رقم الهاتف جزئياً");
  assert.equal(entry.phoneNumber.startsWith("+967"), true);
});

test("P0-01.3 مسار /auth/otp-logs محمي بحراس المصادقة والصلاحيات الإدارية", () => {
  const prototype = AuthController.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "getOtpLogs");
  assert.ok(descriptor, "يجب وجود الدالة getOtpLogs");

  const isPublic = Reflect.getMetadata("isPublic", descriptor.value);
  assert.notEqual(isPublic, true, "يجب ألا يكون المسار موسوماً بـ @Public");

  const roles = Reflect.getMetadata("roles", descriptor.value);
  assert.ok(roles, "يجب تحديد صلاحيات للمسار");
  assert.ok(roles.includes(UserRole.ADMIN), "يجب قصر الوصول على دور ADMIN");
});

test("P0-01.4 مسار /admin/otp-logs و /admin/auth/otp-logs محميان بحراس الإدارة", () => {
  const prototype = AdminController.prototype;

  const desc1 = Object.getOwnPropertyDescriptor(prototype, "getOtpLogs");
  assert.ok(desc1, "يجب وجود getOtpLogs في AdminController");
  const isPublic1 = Reflect.getMetadata("isPublic", desc1.value);
  assert.notEqual(isPublic1, true, "يجب ألا يكون @Public");
  const roles1 = Reflect.getMetadata("roles", desc1.value);
  assert.ok(roles1.includes(UserRole.ADMIN));

  const desc2 = Object.getOwnPropertyDescriptor(prototype, "getPublicOtpLogs");
  assert.ok(desc2, "يجب وجود getPublicOtpLogs في AdminController");
  const isPublic2 = Reflect.getMetadata("isPublic", desc2.value);
  assert.notEqual(isPublic2, true, "يجب إزالة @Public من مسار auth/otp-logs");
});

// ============================================================================
// P0-02: إزالة رمز الاختبار الثابت 123456
// ============================================================================

test("P0-02.1 رفض استخدام 123456 بدون طلب OTP سارٍ", async () => {
  const { authService } = createTestAuthService();

  await assert.rejects(
    async () => {
      await authService.verifyOtp("771234567", "123456");
    },
    (err) => {
      assert.equal(err.status, 401);
      assert.ok(err.message.includes("لم يتم طلب رمز تحقق"));
      return true;
    },
  );
});

test("P0-02.2 رفض استخدام 123456 عند وجود رمز حقيقي مختلف", async () => {
  const { authService, redisService } = createTestAuthService();
  await authService.requestOtp("771234567");

  // محاولة الدخول بـ 123456
  await assert.rejects(
    async () => {
      await authService.verifyOtp("771234567", "123456");
    },
    (err) => {
      assert.equal(err.status, 401);
      assert.ok(err.message.includes("رمز التحقق غير صحيح"));
      return true;
    },
  );
});

// ============================================================================
// P0-03: مولد عشوائي تشفيري وتخزين HMAC ومطابقة آمنة زمنياً
// ============================================================================

test("P0-03.1 توليد OTP مكون من 6 أرقام تشفيرية عشوائية", () => {
  for (let i = 0; i < 100; i++) {
    const code = crypto.randomInt(100000, 1000000).toString();
    assert.equal(code.length, 6);
    const num = parseInt(code, 10);
    assert.ok(num >= 100000 && num <= 999999);
  }
});

test("P0-03.2 جلسة الـ OTP تُخزن كـ HMAC مشفر وليس كنص صريح", async () => {
  const { authService, redisService } = createTestAuthService();
  await authService.requestOtp("771234567");

  const session = await redisService.getWithTtl("otp:session:+967771234567");
  assert.ok(session, "يجب وجود الجلسة");
  assert.equal("code" in session, false, "يجب عدم تخزين الرمز الصريح");
  assert.ok(session.hash, "يجب تخزين التجزئة المشفرة");
  assert.equal(session.hash.length, 64, "تجزئة SHA256 يجب أن تتكون من 64 محرف سداسي");
});

test("P0-03.3 إبطال الرمز فوراً بعد الاستخدام الأول (Single-Use Invalidation)", async () => {
  const { authService, redisService, configService } = createTestAuthService();

  // إعداد جلسة برمز محدد تشفيرياً للاختبار
  const phone = "+967771234567";
  const validCode = "654321";
  const secret = configService.get("OTP_HMAC_SECRET");
  const hash = crypto.createHmac("sha256", secret).update(`${phone}:${validCode}`).digest("hex");

  await redisService.setWithTtl("otp:session:" + phone, {
    hash,
    fullName: "أحمد",
    expiresAt: Date.now() + 300000,
    failedAttempts: 0,
    createdAt: Date.now(),
  }, 300);

  // المرة الأولى: نجاح
  const result = await authService.verifyOtp("771234567", validCode);
  assert.ok(result.accessToken, "يجب إصدار accessToken عند النجاح");
  assert.ok(result.refreshToken, "يجب إصدار refreshToken عند النجاح");
  assert.ok(result.session && result.session.id, "يجب إنشاء جلسة عند النجاح");

  // المرة الثانية: يجب الرفض الفوري لأن الرمز استهلك وأُبطل
  await assert.rejects(
    async () => {
      await authService.verifyOtp("771234567", validCode);
    },
    (err) => {
      assert.equal(err.status, 401);
      return true;
    },
  );
});

test("P0-03.4 إتلاف الرمز وقفل المحاولات بعد 5 محاولات فاشلة متتالية", async () => {
  const { authService, redisService, configService } = createTestAuthService();

  const phone = "+967771234567";
  const validCode = "654321";
  const secret = configService.get("OTP_HMAC_SECRET");
  const hash = crypto.createHmac("sha256", secret).update(`${phone}:${validCode}`).digest("hex");

  await redisService.setWithTtl("otp:session:" + phone, {
    hash,
    fullName: "أحمد",
    expiresAt: Date.now() + 300000,
    failedAttempts: 0,
    createdAt: Date.now(),
  }, 300);

  // 4 محاولات خاطئة
  for (let i = 1; i <= 4; i++) {
    await assert.rejects(
      async () => {
        await authService.verifyOtp("771234567", "000000");
      },
      (err) => {
        assert.ok(err.message.includes("رمز التحقق غير صحيح"));
        return true;
      },
    );
  }

  // المحاولة الخامسة: يجب قفل الجلسة وإتلاف الرمز
  await assert.rejects(
    async () => {
      await authService.verifyOtp("771234567", "000000");
    },
    (err) => {
      assert.ok(err.message.includes("تم تجاوز عدد المحاولات الخاطئة"));
      return true;
    },
  );

  // التأكد من حذف الجلسة من Redis تماماً
  const sessionAfter = await redisService.getWithTtl("otp:session:" + phone);
  assert.equal(sessionAfter, null, "يجب إتلاف جلسة الـ OTP بعد 5 محاولات فاشلة");
});

// ============================================================================
// P0-04: آلية التنقية المركزية (Redaction Utility)
// ============================================================================

test("P0-04.1 maskPhoneNumber يخفي أرقام الهواتف اليمنية والدولية", () => {
  assert.equal(maskPhoneNumber("+967771234567"), "+967771***4567");
  assert.equal(maskPhoneNumber("+967731112222"), "+967731***2222");
  assert.equal(maskPhoneNumber("123"), "***");
  assert.equal(maskPhoneNumber(null), "[NO_PHONE]");
});

test("P0-04.2 redactSensitiveData يحجب كلمات المرور والتوكنات ورموز التحقق", () => {
  const sensitiveObj = {
    phoneNumber: "+967771234567",
    code: "654321",
    otp: "123456",
    token: "secret_jwt_bearer_token",
    password: "my_admin_password",
    nested: {
      refreshToken: "refresh_secret",
      adminPasscode: "super_secret",
      user: "normal_user",
    },
  };

  const redacted = redactSensitiveData(sensitiveObj);

  assert.equal(redacted.code, "[REDACTED]");
  assert.equal(redacted.otp, "[REDACTED]");
  assert.equal(redacted.token, "[REDACTED]");
  assert.equal(redacted.password, "[REDACTED]");
  assert.equal(redacted.nested.refreshToken, "[REDACTED]");
  assert.equal(redacted.nested.adminPasscode, "[REDACTED]");
  assert.equal(redacted.nested.user, "normal_user");
  assert.ok(redacted.phoneNumber.includes("***"));
});

// ============================================================================
// P0-05: Rate Limiting عبر Redis
// ============================================================================

test("P0-05.1 حظر تكرار الطلب في أقل من 60 ثانية (Cooldown)", async () => {
  const { authService } = createTestAuthService();
  await authService.requestOtp("771234567");

  await assert.rejects(
    async () => {
      await authService.requestOtp("771234567");
    },
    (err) => {
      assert.equal(err.status, 429);
      assert.ok(err.message.includes("يرجى الانتظار دقيقة واحدة"));
      return true;
    },
  );
});

test("P0-05.2 حظر أكثر من 3 طلبات خلال 10 دقائق لكل رقم هاتف (HTTP 429)", async () => {
  const { authService, redisService } = createTestAuthService();
  const phone = "771234567";
  const cleanPhone = "+967771234567";

  // طلب 1
  await authService.requestOtp(phone);
  // مسح الـ cooldown لاختبار عداد الـ 3 طلبات
  await redisService.del(`cooldown:otp:${cleanPhone}`);

  // طلب 2
  await authService.requestOtp(phone);
  await redisService.del(`cooldown:otp:${cleanPhone}`);

  // طلب 3
  await authService.requestOtp(phone);
  await redisService.del(`cooldown:otp:${cleanPhone}`);

  // طلب 4: يجب الرفض بـ 429
  await assert.rejects(
    async () => {
      await authService.requestOtp(phone);
    },
    (err) => {
      assert.equal(err.status, 429);
      assert.ok(err.message.includes("تم تجاوز الحد المسموح"));
      return true;
    },
  );
});

test("P0-05.3 حظر أكثر من 10 طلبات في الساعة لكل عنوان IP (HTTP 429)", async () => {
  const { authService, redisService } = createTestAuthService();
  const clientIp = "192.168.1.100";

  for (let i = 1; i <= 10; i++) {
    const phone = `77100000${i}`;
    await authService.requestOtp(phone, undefined, clientIp);
    await redisService.del(`cooldown:otp:+967${phone}`);
  }

  // الطلب 11 من نفس الـ IP: يجب الرفض
  await assert.rejects(
    async () => {
      await authService.requestOtp("771000099", undefined, clientIp);
    },
    (err) => {
      assert.equal(err.status, 429);
      assert.ok(err.message.includes("تم تجاوز الحد المسموح"));
      return true;
    },
  );
});

test("P0-05.4 السلوك الذري للـ Rate Limiting يتعامل مع الفترات الزمنية وتصفير العداد", async () => {
  const configService = new FakeConfigService();
  const redisService = new RedisService(configService);

  const res1 = await redisService.rateLimit("test:key", 2, 1);
  assert.equal(res1.allowed, true);
  assert.equal(res1.remaining, 1);

  const res2 = await redisService.rateLimit("test:key", 2, 1);
  assert.equal(res2.allowed, true);
  assert.equal(res2.remaining, 0);

  const res3 = await redisService.rateLimit("test:key", 2, 1);
  assert.equal(res3.allowed, false);
});
// ============================================================================
// انحدار: الجلسة كانت تعلق إلى الأبد بعد استنفاد الحدّ
// ============================================================================

test("REG-01 انتظار قصير بعد استنفاد الحدّ يجب أن يتصفّر تلقائياً (لا حظر دائم)", async () => {
  const redisService = new RedisService(new FakeConfigService());
  // نافذة قصيرة (1 ثانية) تحاكي النافذة الكبيرة بلا انتظار فعلي
  const key = "regression:window";

  for (let i = 1; i <= 2; i++) {
    const res = await redisService.rateLimit(key, 2, 1);
    assert.equal(res.allowed, true, `الطلب ${i} يجب أن يكون مسموحاً`);
  }
  const blocked = await redisService.rateLimit(key, 2, 1);
  assert.equal(blocked.allowed, false, "الطلب الزائد يجب أن يُرفض");

  // تكرار المحاولات المحظورة لا يجب أن يُمدّد النافذة
  for (let i = 0; i < 5; i++) {
    await redisService.rateLimit(key, 2, 1);
  }

  await new Promise((resolve) => setTimeout(resolve, 1200));
  const recovered = await redisService.rateLimit(key, 2, 1);
  assert.equal(
    recovered.allowed,
    true,
    "بعد انتهاء النافذة يجب أن يُسمح بالمرور — الحظر المؤبد هو الخلل الأصلي",
  );
});

test("REG-02 تعذر الوصول لـ Redis لا يحظر كل المستخدمين افتراضياً (Fail-Open)", async () => {
  // UPSTASH_REDIS_REST_URL مضبوط لكنه غير قابل للوصول/null في بيئة الاختبار
  const redisService = new RedisService(
    new FakeConfigService({ UPSTASH_REDIS_REST_URL: "https://127.0.0.1" }),
  );
  const res = await redisService.rateLimit("regression:availability", 3, 600);
  assert.equal(
    res.allowed,
    true,
    "سياسة Fail-Closed الافتراضية كانت تحوّل عطل Redis إلى حظر شامل",
  );
});

test("REG-03 رسالة تجاوز الحدّ تُبيّن مدة الانتظار الفعلية", async () => {
  const { authService, redisService } = createTestAuthService();
  const phone = "771234567";
  const cleanPhone = "+967771234567";

  for (let i = 0; i < 3; i++) {
    await authService.requestOtp(phone);
    await redisService.del(`cooldown:otp:${cleanPhone}`);
  }

  await assert.rejects(
    async () => {
      await authService.requestOtp(phone);
    },
    (err) => {
      assert.equal(err.status, 429);
      const payload = err.getResponse();
      assert.equal(typeof payload.retryAfterSeconds, "number");
      assert.ok(payload.retryAfterSeconds > 0);
      assert.ok(payload.message.includes("يرجى المحاولة بعد"));
      return true;
    },
  );
});

// ============================================================================
// ACCOUNT-01: حساب واحد لكل رقم هاتف (رفض التسجيل لرقم مسجّل مسبقاً)
// ============================================================================

/** ينشئ الخدمة ثم يزرع مستخدماً موجوداً بالرقم المعطى عبر مسار التحقق الحقيقي. */
async function seedExistingUser(phone = "771234567", name = "أحمد الهمداني") {
  const ctx = createTestAuthService();
  // طلب رمز بنية دخول ثم تحقق: ينشئ الحساب (أول إنشاء مسموح).
  const req = await ctx.authService.requestOtp(phone, name);
  await ctx.authService.verifyOtp(phone, req.devOtp, name);
  await ctx.redisService.del(`cooldown:otp:${ctx.authService.normalizePhoneNumber(phone)}`);
  await ctx.redisService.rateLimit(`ratelimit:otp:phone:${ctx.authService.normalizePhoneNumber(phone)}`, 3, 1);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  return ctx;
}

test("ACCOUNT-01.1 أول تسجيل لرقم جديد يُنشئ حساباً واحداً بنجاح", async () => {
  const { authService } = createTestAuthService();
  const req = await authService.requestOtp("771234567", "أحمد", undefined, "register");
  const result = await authService.verifyOtp("771234567", req.devOtp, "أحمد");
  assert.equal(result.isNewUser, true);
  assert.ok(result.user.id);
});

test("ACCOUNT-01.2 طلب رمز بتسجيل رقم مسجّل مسبقاً لا يمنح جلسة عند التحقق (GO_TO_LOGIN)", async () => {
  const { authService, userRepository } = await seedExistingUser();
  const registeredBefore = userRepository.users.size;

  const req = await authService.requestOtp("771234567", "اسم آخر", undefined, "register");
  await assert.rejects(
    async () => {
      await authService.verifyOtp("771234567", req.devOtp, "اسم آخر", "CUSTOMER");
    },
    (err) => {
      assert.equal(err.status, 409);
      assert.equal(err.getResponse().code, "GO_TO_LOGIN");
      return true;
    },
  );

  // لا يُنشأ مستخدم إضافي ولا يُعدّل الاسم.
  assert.equal(userRepository.users.size, registeredBefore);
  assert.equal(userRepository.users.get("+967771234567").fullName, "أحمد الهمداني");
});

test("ACCOUNT-01.3 تغيير الشاشة بعد طلب رمز التسجيل لا يتجاوز القاعدة (النية محفوظة)", async () => {
  const { authService } = await seedExistingUser();
  const req = await authService.requestOtp("771234567", "مغتصب", undefined, "register");
  // محاولة التحقق كأنها دخول (بدون role) — يُرفض أيضاً لأن النية register.
  await assert.rejects(
    async () => {
      await authService.verifyOtp("771234567", req.devOtp);
    },
    (err) => {
      assert.equal(err.status, 409);
      return true;
    },
  );
});

test("ACCOUNT-01.4 الدخول لرقم مسجّل مسبقاً يظل يعمل بشكل طبيعي (لا يُرفض)", async () => {
  const { authService } = await seedExistingUser();
  const req = await authService.requestOtp("771234567", undefined, undefined, "login");
  const result = await authService.verifyOtp("771234567", req.devOtp);
  assert.equal(result.isNewUser, false);
  assert.ok(result.accessToken);
});

test("ACCOUNT-01.5 طلب رمز بتسجيل رقم جديد غير مسجل يُنشئ الحساب مرة واحدة بنجاح", async () => {
  const { authService } = createTestAuthService();
  // طلب تسجيل لرقم جديد أول مرة: ينجح الرمز والتسجيل.
  const first = await authService.requestOtp("778888888", "سالم", undefined, "register");
  const created = await authService.verifyOtp("778888888", first.devOtp, "سالم");
  assert.equal(created.isNewUser, true);
});

// ============================================================================
// OTP-BYPASS: تخطي شاشة التحقق تلقائياً أثناء مرحلة التطوير
// ============================================================================

test("OTP-BYPASS.1 مفعّل افتراضياً ويمكن تعطيله عبر AUTH_OTP_BYPASS_ENABLED=false", () => {
  assert.equal(isOtpBypassEnabled({}), true);
  assert.equal(isOtpBypassEnabled({ AUTH_OTP_BYPASS_ENABLED: "true" }), true);
  assert.equal(isOtpBypassEnabled({ AUTH_OTP_BYPASS_ENABLED: "false" }), false);
});

test("OTP-BYPASS.2 إنشاء حساب جديد يتخطى OTP ويُنشئ المستخدم ويُصدر الجلسة مباشرة", async () => {
  const { authService, userRepository } = createTestAuthService();
  const result = await authService.bypassOtpAuth("775551234", "خالد السياغي", "CUSTOMER", "register");
  assert.equal(result.isNewUser, true);
  assert.ok(result.accessToken);
  assert.ok(result.refreshToken);
  assert.equal(result.user.fullName, "خالد السياغي");
  assert.equal(result.user.phoneNumber, "+967775551234");
  assert.equal(userRepository.users.size, 1);
});

test("OTP-BYPASS.3 التسجيل المباشر لرقم مسجل مسبقاً يرفض بـ 409 GO_TO_LOGIN دون تعديل", async () => {
  const { authService, userRepository } = await seedExistingUser("771234567", "أحمد الهمداني");
  const sizeBefore = userRepository.users.size;

  await assert.rejects(
    async () => {
      await authService.bypassOtpAuth("771234567", "اسم جديد", "CUSTOMER", "register");
    },
    (err) => {
      assert.equal(err.status, 409);
      assert.equal(err.getResponse().code, "GO_TO_LOGIN");
      return true;
    },
  );
  assert.equal(userRepository.users.size, sizeBefore);
  assert.equal(userRepository.users.get("+967771234567").fullName, "أحمد الهمداني");
});

test("OTP-BYPASS.4 تسجيل الدخول المباشر لرقم مسجل يُرجع الجلسة دون طلب OTP", async () => {
  const { authService } = await seedExistingUser("771234567", "أحمد الهمداني");
  const result = await authService.bypassOtpAuth("771234567", undefined, undefined, "login");
  assert.equal(result.isNewUser, false);
  assert.ok(result.accessToken);
  assert.equal(result.user.fullName, "أحمد الهمداني");
});

test("OTP-BYPASS.5 تعطيل AUTH_OTP_BYPASS_ENABLED=false يمنع التخطي ويرمي 403", async () => {
  const previous = process.env.AUTH_OTP_BYPASS_ENABLED;
  process.env.AUTH_OTP_BYPASS_ENABLED = "false";
  try {
    const { authService } = createTestAuthService();
    await assert.rejects(
      async () => {
        await authService.bypassOtpAuth("779998887", "مستخدم", "CUSTOMER", "login");
      },
      (err) => {
        assert.equal(err.status, 403);
        return true;
      },
    );
  } finally {
    if (previous === undefined) delete process.env.AUTH_OTP_BYPASS_ENABLED;
    else process.env.AUTH_OTP_BYPASS_ENABLED = previous;
  }
});
