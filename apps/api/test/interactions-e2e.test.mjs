/**
 * E2E للتفاعلات: المتابعة، المفضلة، ومنتجات المتجر (المرحلة 3)، ثم طلبات الحجز
 * ومركز تفاعلات البائع (المرحلتان 4 و5) في الأسطر التالية من نفس الملف.
 *
 * يعمل بالوضع المعزول in-memory (نفس نمط api-e2e.test.mjs):
 *   NODE_ENV=test + DB_ALLOW_IN_MEMORY=true
 *
 * المصادقة: مسار OTP. في بيئة الاختبار (NODE_ENV=test) يُرجع `devOtp` صراحةً
 * ليتمكن الاختبار من إكمال التحقق دون مزوّد SMS.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");
const entry = path.join(apiRoot, "dist-smoke", "main.js");
const PORT = Number(process.env.E2E_INTERACTIONS_PORT || 3231);
const BASE = `http://127.0.0.1:${PORT}/api/v1`;

// معرّفات البذرة في InMemoryStore
const STORE_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PRODUCT_1 = "10000000-0000-4000-8000-000000000001";
const SELLER_1_PHONE = "+967777111222";

let child;
let serverReady = false;
let isolatedCwd;

function waitForExit(proc, timeoutMs) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve("timeout"), timeoutMs);
    proc.once("exit", (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

async function waitForServer() {
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/admin/auth/status`);
      if (res.ok) return true;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function call(
  pathname,
  { method = "GET", body, token, raw = false } = {},
) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (raw) return { status: res.status, text };
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

/**
 * مساعدات المصادقة لاختبارات E2E.
 *
 * ملاحظة أمنية مقصودة: رمز OTP محجوب في كل السجلات ولا يُعاد عبر أي مسار HTTP
 * (اختبار phase1-security-hardening يفرض ذلك). لذلك لا يوجد "رمز سحري" في
 * الإنتاج. في اختبارات التكامل فقط يستخدم `test-only/login` (مسجّل فقط عند
 * NODE_ENV=test + DB_ALLOW_IN_MEMORY=true، ومستبعد من Swagger) لإصدار جلسة عبر
 * نفس AuthService، دون تعديل تدفق OTP الحقيقي.
 */
async function seedUser(phoneNumber, fullName, role = "CUSTOMER") {
  const res = await call("/test-only/seed-user", {
    method: "POST",
    body: { phoneNumber, fullName, role },
  });
  assert.equal(res.status, 201, `seed-user فشل: ${JSON.stringify(res.json)}`);
  return res.json.data;
}

/** تسجيل الدخول في E2E عبر مسار الاختبار الداخلي. */
async function loginWithOtp(phoneNumber, fullName, role) {
  const res = await call("/test-only/login", {
    method: "POST",
    body: { phoneNumber, fullName, role },
  });
  assert.equal(res.status, 200, `test-only/login فشل: ${JSON.stringify(res.json)}`);
  assert.ok(res.json.data?.accessToken, "لا يوجد accessToken");
  return res.json.data.accessToken;
}

test.before(async () => {
  if (!existsSync(entry)) {
    console.error(`E2E SKIPPED: ${entry} غير موجود. ابنِ المشروع أولاً.`);
    return;
  }
  isolatedCwd = mkdtempSync(path.join(tmpdir(), "qatfa-int-e2e-"));
  child = spawn(process.execPath, [entry], {
    cwd: isolatedCwd,
    env: {
      ...process.env,
      NODE_ENV: "test",
      DB_ALLOW_IN_MEMORY: "true",
      PORT: String(PORT),
      HOST: "127.0.0.1",
      DATABASE_URL: "",
      DB_HOST: "localhost",
      DB_PASSWORD: "",
      JWT_SECRET: "interactions-e2e-secret-0123456789-abcdefghij",
      JWT_REFRESH_PEPPER: "interactions-e2e-pepper-0123456789-abcdefghij",
      ADMIN_PASSCODE: "123456",
      COOKIE_SECURE: "false",
      REDIS_HOST: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", () => {});
  child.stderr.on("data", () => {});
  serverReady = await waitForServer();
});

test.after(async () => {
  if (child) {
    child.kill();
    await waitForExit(child, 8000);
  }
  if (isolatedCwd) {
    try {
      rmSync(isolatedCwd, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
});

function requireServer() {
  assert.ok(serverReady, "الخادم التجريبي لم يبدأ خلال المهلة");
}

test("INT-01 مسارات التفاعلات الجديدة ترفض الطلبات بلا رمز (401)", async () => {
  requireServer();
  const routes = [
    { path: `/stores/${STORE_1}/follow`, method: "POST" },
    { path: "/me/following", method: "GET" },
    { path: "/me/favorites", method: "GET" },
    { path: `/favorites/PRODUCT/${PRODUCT_1}`, method: "POST" },
    { path: "/bookings/requests/me", method: "GET" },
    { path: "/bookings/requests/inbox", method: "GET" },
  ];
  for (const route of routes) {
    const res = await call(route.path, { method: route.method });
    assert.equal(
      res.status,
      401,
      `${route.method} ${route.path} يجب أن يرفض بلا رمز`,
    );
  }
});

test("INT-02 منتجات المتجر عامة ومُرقّمة بمؤشر cursor", async () => {
  requireServer();
  const res = await call(`/stores/${STORE_1}/products?limit=1`);
  assert.equal(res.status, 200);
  const body = res.json;
  assert.equal(body.success, true);
  assert.ok(Array.isArray(body.data));
  assert.ok(body.data.length <= 1);
  assert.ok(body.pagination, "لا يوجد كائن pagination");
  assert.equal(body.pagination.limit, 1);

  const missing = await call("/stores/not-a-store/products");
  assert.equal(missing.status, 404);
});

test("INT-03 متابعة/إلغاء متابعة idempotent + منع متابعة المتجر الشخصي", async () => {
  requireServer();
  const buyerToken = await loginWithOtp(
    "+967770900111",
    "مشتري اختبار المتابعة",
  );

  const follow = await call(`/stores/${STORE_1}/follow`, {
    method: "POST",
    token: buyerToken,
  });
  assert.equal(follow.status, 200);
  assert.equal(follow.json.data.isFollowing, true);
  const followersAfterFollow = follow.json.data.followersCount;
  assert.ok(followersAfterFollow >= 1);

  const unfollow = await call(`/stores/${STORE_1}/follow`, {
    method: "POST",
    token: buyerToken,
  });
  assert.equal(unfollow.status, 200);
  assert.equal(unfollow.json.data.isFollowing, false);
  assert.equal(
    unfollow.json.data.followersCount,
    Math.max(0, followersAfterFollow - 1),
    "إلغاء المتابعة يجب أن ينقص العدّاد واحداً بالضبط",
  );

  // Toggle ثالث: يعود true — لا تكرار في السجل لأن القيد Unique
  const again = await call(`/stores/${STORE_1}/follow`, {
    method: "POST",
    token: buyerToken,
  });
  assert.equal(again.json.data.isFollowing, true);
  assert.equal(again.json.data.followersCount, followersAfterFollow);

  const following = await call("/me/following", { token: buyerToken });
  assert.equal(following.status, 200);
  assert.ok(
    following.json.data.some((row) => row.store?.id === STORE_1),
    "المتجر المتابع يجب أن يظهر في /me/following",
  );

  // البائع يحاول متابعة متجره
  const sellerToken = await loginWithOtp(SELLER_1_PHONE, "أبو هيثم الهمداني");
  const selfFollow = await call(`/stores/${STORE_1}/follow`, {
    method: "POST",
    token: sellerToken,
  });
  assert.equal(selfFollow.status, 403);
});

test("INT-04 المفضلة: toggle، duplicate prevention، قائمة مرقّمة", async () => {
  requireServer();
  const token = await loginWithOtp("+967770900222", "مشتري اختبار المفضلة");

  const add = await call(`/favorites/PRODUCT/${PRODUCT_1}`, {
    method: "POST",
    token,
  });
  assert.equal(add.status, 200);
  assert.equal(add.json.data.isFavorite, true);

  // Toggle ثانٍ يزيل — لا صفوف مكررة (uq_favorite)
  const remove = await call(`/favorites/PRODUCT/${PRODUCT_1}`, {
    method: "POST",
    token,
  });
  assert.equal(remove.json.data.isFavorite, false);

  const addAgain = await call(`/favorites/PRODUCT/${PRODUCT_1}`, {
    method: "POST",
    token,
  });
  assert.equal(addAgain.json.data.isFavorite, true);

  const list = await call("/me/favorites?targetType=PRODUCT", { token });
  assert.equal(list.status, 200);
  assert.equal(list.json.data.length, 1);
  assert.equal(list.json.data[0].targetId, PRODUCT_1);

  const invalidType = await call(`/favorites/REVIEW/${PRODUCT_1}`, {
    method: "POST",
    token,
  });
  assert.equal(invalidType.status, 400);
});
