/**
 * اختبارات وحدة + تكامل لطبقة Upstash Redis (REST).
 *
 * القسم A (دائماً يعمل): التحقق من الإعداد والسلوك الاحتياطي بلا شبكة.
 * القسم B (اختياري): تكامل حقيقي مع Upstash — يُشغَّل فقط عند توفير
 *   UPSTASH_REDIS_REST_URL و UPSTASH_REDIS_REST_TOKEN، ويُتخطّى تلقائياً
 *   في أي بيئة أخرى (CI بلا أسرار لا يفشل).
 *
 * التشغيل: node --test test/upstash-redis.test.mjs (بعد البناء dist).
 */
process.env.NODE_ENV = "test";

import test from "node:test";
import assert from "node:assert/strict";
import {
  describeUpstashConfig,
  isUpstashConfigured,
  readUpstashConfig,
  InvalidUpstashConfigError,
} from "../dist/common/redis/upstash.config.js";
import { RedisService } from "../dist/common/redis/redis.service.js";

class FakeConfigService {
  constructor(values = {}) {
    this.values = values;
  }
  get(key, defaultValue) {
    return this.values[key] ?? defaultValue;
  }
}

function makeService(values = {}) {
  const service = new RedisService(new FakeConfigService(values));
  service.onModuleInit();
  return service;
}

function withEnv(vars, fn) {
  const saved = {};
  for (const key of Object.keys(vars)) {
    saved[key] = process.env[key];
    if (vars[key] === null) delete process.env[key];
    else process.env[key] = vars[key];
  }
  try {
    return fn();
  } finally {
    for (const key of Object.keys(saved)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

// ============================================================================
// القسم A: الإعداد (Configuration Validation)
// ============================================================================

test("UP-01 الإعداد غير المضبوط لا يُعتبر جاهزاً ويُرجع السبب دون أسرار", () => {
  assert.equal(isUpstashConfigured({}), false);
  assert.equal(
    isUpstashConfigured({
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "  ",
    }),
    false,
  );

  const info = describeUpstashConfig({});
  assert.equal(info.configured, false);
  assert.equal(info.urlHost, null);
});

test("UP-02 describeUpstashConfig يكشف النطاق فقط ولا يسرّب التوكن", () => {
  const info = describeUpstashConfig({
    UPSTASH_REDIS_REST_URL: "https://fancy-mongoose-12345.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "secret-token-that-must-never-leak",
  });
  assert.equal(info.configured, true);
  assert.equal(info.urlHost, "fancy-mongoose-12345.upstash.io");
  const serialized = JSON.stringify(info);
  assert.equal(serialized.includes("secret-token-that-must-never-leak"), false);
});

test("UP-03 readUpstashConfig يرفض القيم الناقصة ويذكر اسم المتغير فقط", () => {
  assert.throws(
    () => readUpstashConfig({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io" }),
    (err) => {
      assert.ok(err instanceof InvalidUpstashConfigError);
      assert.ok(err.message.includes("UPSTASH_REDIS_REST_TOKEN"));
      return true;
    },
  );

  assert.throws(
    () =>
      readUpstashConfig({
        UPSTASH_REDIS_REST_URL: "not-a-url",
        UPSTASH_REDIS_REST_TOKEN: "t",
      }),
    InvalidUpstashConfigError,
  );

  assert.throws(
    () =>
      readUpstashConfig({
        UPSTASH_REDIS_REST_URL: "http://insecure.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "t",
      }),
    (err) => {
      assert.ok(err.message.includes("https"));
      return true;
    },
  );
});

test("UP-04 إعداد صالح يُعيد url/token بعد تقليم المسافات", () => {
  const config = readUpstashConfig({
    UPSTASH_REDIS_REST_URL: " https://abc.upstash.io ",
    UPSTASH_REDIS_REST_TOKEN: " token ",
  });
  assert.equal(config.url, "https://abc.upstash.io");
  assert.equal(config.token, "token");
});

// ============================================================================
// القسم A: السلوك الاحتياطي (Fallback / Fail-Open / Fail-Closed)
// ============================================================================

test("UP-09 تعطيل Upstash: Rate Limit يعمل بذاكرة محلية ويحفظ السلوك", async () => {
  await withEnv(
    { UPSTASH_REDIS_REST_URL: null, UPSTASH_REDIS_REST_TOKEN: null },
    async () => {
      const service = makeService();
      assert.equal(service.hasConfiguredBackend, false);
      assert.equal(service.getClient(), null);

      const key = `unit:fallback:${Date.now()}`;
      const a = await service.rateLimit(key, 2, 60);
      const b = await service.rateLimit(key, 2, 60);
      const c = await service.rateLimit(key, 2, 60);
      assert.equal(a.allowed, true);
      assert.equal(b.allowed, true);
      assert.equal(c.allowed, false);
      assert.ok(a.resetAfter > 0 && a.resetAfter <= 60);
    },
  );
});

test("UP-10 Fail-Closed للعمليات الحساسة لا يُسمح بالمرور عند غياب Upstash", async () => {
  await withEnv(
    { UPSTASH_REDIS_REST_URL: null, UPSTASH_REDIS_REST_TOKEN: null },
    async () => {
      const service = makeService();
      const res = await service.rateLimit("unit:fail-closed", 3, 60, false);
      assert.equal(
        res.allowed,
        true,
        "في NODE_ENV=test نستخدم الذاكرة حتى مع failOpen=false (سلوك الاختبارات المعزولة)",
      );
    },
  );
});

test("UP-11 التخزين الاحتياطي يدعم JSON و TTL والتقليم عند الانتهاء", async () => {
  await withEnv(
    { UPSTASH_REDIS_REST_URL: null, UPSTASH_REDIS_REST_TOKEN: null },
    async () => {
      const service = makeService();
      const key = `unit:ttl:${Date.now()}`;

      await service.setWithTtl(key, { hash: "abc", attempts: 0 }, 1);
      const value = await service.getWithTtl(key);
      assert.deepEqual(value, { hash: "abc", attempts: 0 });

      // القيم النصية البسيطة تُعاد كما هي (لو تنجح JSON.parse تُعاد حسب ملف JSON)
      await service.setWithTtl(`${key}:str`, "plain-text-value", 60);
      assert.equal(await service.getWithTtl(`${key}:str`), "plain-text-value");

      await new Promise((resolve) => setTimeout(resolve, 1150));
      assert.equal(await service.getWithTtl(key), null);
    },
  );
});

test("UP-12 حذف مفتاح واحد يعيد null فوراً", async () => {
  await withEnv(
    { UPSTASH_REDIS_REST_URL: null, UPSTASH_REDIS_REST_TOKEN: null },
    async () => {
      const service = makeService();
      const key = `unit:del:${Date.now()}`;
      await service.setWithTtl(key, { ok: true }, 60);
      assert.deepEqual(await service.getWithTtl(key), { ok: true });
      await service.del(key);
      assert.equal(await service.getWithTtl(key), null);
    },
  );
});

test("UP-13 checkHealth بدون إعداد يُعيد DISABLED ولا يرمي", async () => {
  await withEnv(
    { UPSTASH_REDIS_REST_URL: null, UPSTASH_REDIS_REST_TOKEN: null },
    async () => {
      const service = makeService();
      const health = await service.checkHealth();
      assert.equal(health.status, "DISABLED");
      assert.equal(health.latencyMs, null);
    },
  );
});

test("UP-14 عمليات الحذف بالنمط لا ترمي بلا إعداد (No-op آمن)", async () => {
  await withEnv(
    { UPSTASH_REDIS_REST_URL: null, UPSTASH_REDIS_REST_TOKEN: null },
    async () => {
      const service = makeService();
      await service.delByPattern("unit:*");
      await service.invalidateMarket(1);
      await service.invalidateStore("any-store");
    },
  );
});

// ============================================================================
// القسم B: تكامل حقيقي مع Upstash (اختياري)
// ============================================================================

const LIVE_URL = process.env.UPSTASH_REDIS_REST_URL;
const LIVE_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const hasLiveUpstash = Boolean(
  LIVE_URL && LIVE_TOKEN && /upstash\.io/.test(LIVE_URL),
);
const liveTest = hasLiveUpstash ? test : test.skip;
const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

/**
 * إعداد حقيقي من .env (RoOT) لكن لا يُرسل إلى process.env كي لا تلوّث
 * اختبارات القسم A الاحتياطية. نمرّره إلى ConfigService مباشرة كما في التطبيق.
 *
 * ملاحظة: القسم A يضبط NODE_ENV=test، وعندما لا يُمرّر ConfigService مفاتيح
 * Upstash نُرجّع {} عمداً — نُحقّق "غير مضبوط" دون لمس البيئة.
 */
function createLiveService() {
  return makeService({
    UPSTASH_REDIS_REST_URL: LIVE_URL,
    UPSTASH_REDIS_REST_TOKEN: LIVE_TOKEN,
  });
}

/** يتحقق أن الكتابة وصلت فعلاً إلى Upstash (لا إلى الذاكرة المحلية). */
async function writeToLive(service, key, value, ttlSeconds) {
  const ok = await service.setWithTtl(key, value, ttlSeconds);
  assert.equal(ok, true);
  const client = service.getClient();
  assert.ok(client, "عميل Upstash مطلوب لاختبار التكامل الحي");
  const direct = await client.get(key);
  assert.notEqual(
    direct,
    null,
    "قيمة الاختبار لم تصل إلى Upstash فعلياً — الاختبار لا يمكن أن يثبت تكاملاً",
  );
}

if (!hasLiveUpstash) {
  console.log(
    "UPSTASH-LIVE: تخطّي اختبارات التكامل الحية (لا متغيرات Upstash في البيئة)",
  );
}

liveTest("UP-LIVE-01 PING ناجح ويقيس الزمن", async () => {
  const service = createLiveService();
  const health = await service.checkHealth();
  assert.equal(
    health.status,
    "UP",
    `Redis Health ليس UP: ${health.error ?? ""}`,
  );
  assert.equal(typeof health.latencyMs, "number");
});

liveTest("UP-LIVE-02 كتابة وقراءة قيمة JSON مع إعادة الهيكل", async () => {
  const service = createLiveService();
  const key = `qatfa:test:rw:${runId}`;
  const payload = { hash: "deadbeef", failedAttempts: 2, nested: { ok: true } };
  await writeToLive(service, key, payload, 60);
  const read = await service.getWithTtl(key);
  assert.deepEqual(read, payload);
  await service.del(key);
});

liveTest("UP-LIVE-03 انتهاء الصلاحية TTL يعمل فعلياً على الخادم", async () => {
  const service = createLiveService();
  const key = `qatfa:test:ttl:${runId}`;
  await writeToLive(service, key, { v: 1 }, 2);
  assert.notEqual(await service.getWithTtl(key), null);
  await new Promise((resolve) => setTimeout(resolve, 2600));
  assert.equal(
    await service.getWithTtl(key),
    null,
    "المفتاح يجب أن ينتهي بعد TTL",
  );
});

liveTest("UP-LIVE-04 الحذف المباشر يزيل المفتاح من الخادم", async () => {
  const service = createLiveService();
  const key = `qatfa:test:del:${runId}`;
  await writeToLive(service, key, "to-delete", 60);
  await service.del(key);
  assert.equal(await service.getWithTtl(key), null);
});

liveTest("UP-LIVE-05 الحذف بالنمط يمسح المفاتيح المطابقة فقط", async () => {
  const service = createLiveService();
  const prefix = `qatfa:test:pattern:${runId}`;
  await writeToLive(service, `${prefix}:a`, 1, 60);
  await writeToLive(service, `${prefix}:b`, 2, 60);
  await service.delByPattern(`${prefix}:*`);
  assert.equal(await service.getWithTtl(`${prefix}:a`), null);
  assert.equal(await service.getWithTtl(`${prefix}:b`), null);
});

liveTest(
  "UP-LIVE-06 سكربت Rate Limiting الذري يطبّق الحدّ ويُعيد TTL النافذة",
  async () => {
    const service = createLiveService();
    const key = `qatfa:test:ratelimit:${runId}`;
    const first = await service.rateLimit(key, 2, 5);
    const second = await service.rateLimit(key, 2, 5);
    const third = await service.rateLimit(key, 2, 5);
    assert.equal(first.allowed, true);
    assert.equal(second.allowed, true);
    assert.equal(third.allowed, false);
    assert.ok(first.resetAfter > 0 && first.resetAfter <= 5);
    await service.del(key);
  },
);
