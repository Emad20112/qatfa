/**
 * اختبار تكامل حقيقي عبر HTTP (End-to-End) لنظام الجلسات في المرحلة الثانية.
 *
 * يشغّل نسخة NestJS المبنية فعلياً (apps/api/dist-smoke/main.js) مع وضع
 * قاعدة بيانات in-memory المعزول والمُصرَّح به للاختبارات فقط
 * (NODE_ENV=test + DB_ALLOW_IN_MEMORY=true)، ثم يستدعي الـ endpoints الحقيقية:
 *   - تسجيل دخول الإدارة (كوكي HttpOnly)
 *   - تجديد الجلسة (تدوير) + رفض الرمز القديم (Replay)
 *   - رفض Access Token منتهي/مزيف/بجمهور مختلف
 *   - refresh/logout + Idempotency + 401 بعد Logout
 *   - عزل جلسات المستخدمين
 *
 * ملاحظة (المرحلة الثالثة): لم يعد التطبيق يتحول إلى in-memory تلقائياً.
 * لذلك نصرّح صراحةً بهذا الوضع، وهو مرفوض في الإنتاج.
 *
 * التشغيل:
 *   node --test apps/api/test/api-e2e.test.mjs
 * المتطلبات: بناء dist أولاً (tsc -p apps/api/tsconfig.json --outDir dist-smoke)
 *             وتعيين ADMIN_PASSCODE و JWT_SECRET في بيئة الاختبار.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createHmac } from "node:crypto";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");
const entry = path.join(apiRoot, "dist-smoke", "main.js");
const PORT = Number(process.env.E2E_PORT || 3210);
const BASE = `http://127.0.0.1:${PORT}/api/v1`;
const ADMIN_USERNAME = process.env.E2E_ADMIN_USERNAME || "test-admin";
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || "123456";

test("Vercel forwards nested API paths without changing the request path", () => {
  const config = JSON.parse(readFileSync(path.join(apiRoot, "vercel.json"), "utf8"));
  const route = config.routes.find((item) => item.dest === "/api/index");
  assert.ok(route);
  const pattern = new RegExp(route.src);
  const transform = route.transforms.find((item) => item.type === "request.path");
  assert.equal(transform.op, "set");
  for (const pathname of ["/api/v1/admin/auth/status", "/api/v1/auth/request-otp"]) {
    assert.match(pathname, pattern);
    assert.equal(pathname.replace(pattern, transform.args), pathname);
  }
});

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

async function call(pathname, { method = "GET", body, token, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  const setCookie = res.headers.get("set-cookie") || "";
  return { status: res.status, json, setCookie };
}

function extractCookieValue(setCookie, name) {
  const m = setCookie.match(new RegExp(`${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : "";
}

test.before(async () => {
  if (!existsSync(entry)) {
    console.error(`E2E SKIPPED: ${entry} غير موجود. ابنِ المشروع أولاً.`);
    return;
  }
  // مجلد عمل مؤقت فارغ: يمنع ConfigModule من قراءة apps/api/.env (الذي يشير
  // إلى قاعدة Postgres بعيدة).
  isolatedCwd = mkdtempSync(path.join(tmpdir(), "qatfa-e2e-"));

  child = spawn(process.execPath, [entry], {
    cwd: isolatedCwd,
    env: {
      ...process.env,
      NODE_ENV: process.env.E2E_NODE_ENV || "test",
      // تصريح صريح بالذاكرة: مسموح في الاختبارات فقط
      DB_ALLOW_IN_MEMORY: "true",
      PORT: String(PORT),
      HOST: "127.0.0.1",
      DATABASE_URL: "",
      DB_HOST: "localhost",
      DB_PASSWORD: "",
      JWT_SECRET: process.env.JWT_SECRET || "e2e-test-secret-0123456789-abcdefghij",
      JWT_REFRESH_PEPPER: process.env.JWT_REFRESH_PEPPER || "e2e-test-pepper-0123456789-abcdefghij",
      ADMIN_PASSCODE,
      ACCESS_TOKEN_TTL: process.env.ACCESS_TOKEN_TTL || "15m",
      COOKIE_SECURE: "false",
      // لا Upstash في اختبار E2E المعزول: RedisService يعمل بذاكرة محلية.
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      // رمز التطوير مخصص لبيئة الاختبار فقط، ويُقاس في هذا الملف عبر API حقيقي.
      AUTH_DEV_OTP_ENABLED: "true",
      VERCEL: "",
      NODE_TLS_REJECT_UNAUTHORIZED: "0",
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

test("favicon is served when the admin build is absent", async () => {
  requireServer();

  const response = await fetch(`http://127.0.0.1:${PORT}/favicon.ico`);
  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type"),
    /image\/(x-icon|vnd\.microsoft\.icon)/,
  );
  assert.deepEqual(
    Buffer.from(await response.arrayBuffer()),
    readFileSync(path.join(apiRoot, "public", "favicon.ico")),
  );
});

test("API startup serves mobile and admin routes and retains genuine 404s", async () => {
  requireServer();

  const adminStatus = await call("/admin/auth/status");
  assert.equal(adminStatus.status, 200);

  const otp = await call("/auth/request-otp", { method: "POST", body: {} });
  assert.equal(otp.status, 400, "invalid OTP requests must reach validation");

  const missing = await call("/route-that-does-not-exist");
  assert.equal(missing.status, 404);
  assert.equal(missing.json.success, false);
});

test("E2E-01 تسجيل دخول الإدارة بالاسم وكلمة المرور يصدر AccessToken قصير العمر + كوكي HttpOnly", async () => {
  requireServer();
  const bad = await call("/admin/auth/login", {
    method: "POST",
    body: { username: ADMIN_USERNAME, password: "wrong-password" },
  });
  assert.equal(bad.status, 401);

  const res = await call("/admin/auth/login", {
    method: "POST",
    body: { username: ADMIN_USERNAME, password: ADMIN_PASSCODE },
  });
  assert.equal(res.status, 200);
  const data = res.json.data;
  assert.ok(data.accessToken && data.accessToken.length > 20);
  assert.equal(data.accessTokenExpiresIn, 900);
  assert.equal(data.user.username, ADMIN_USERNAME);
  assert.ok(Array.isArray(data.user.permissions) && data.user.permissions.length > 0);
  assert.equal(
    data.refreshToken,
    undefined,
    "لا يُرسَل Refresh في جسم الاستجابة",
  );

  assert.ok(res.setCookie.includes("qatfa_admin_rt="));
  assert.ok(res.setCookie.includes("HttpOnly"));
  assert.ok(res.setCookie.includes("SameSite=Strict"));
  assert.ok(res.setCookie.includes("Path=/api/v1/admin/auth"));
});

test("E2E-02 تجديد جلسة الإدارة يدوّر الكوكي ويصدر Access جديداً", async () => {
  requireServer();
  const login = await call("/admin/auth/login", {
    method: "POST",
    body: { username: ADMIN_USERNAME, password: ADMIN_PASSCODE },
  });
  const cookie1 = `qatfa_admin_rt=${extractCookieValue(login.setCookie, "qatfa_admin_rt")}`;

  const refreshed = await call("/admin/auth/refresh", {
    method: "POST",
    cookie: cookie1,
  });
  assert.equal(refreshed.status, 200);
  assert.ok(refreshed.json.data.accessToken);
  const newCookieValue = extractCookieValue(
    refreshed.setCookie,
    "qatfa_admin_rt",
  );
  assert.ok(newCookieValue.length > 10);
  assert.notEqual(
    newCookieValue,
    extractCookieValue(login.setCookie, "qatfa_admin_rt"),
  );
});

test("E2E-03 Access Token الإدارة يفتح مساراً محمياً، ورمز مزيف يُرفض 401", async () => {
  requireServer();
  const login = await call("/admin/auth/login", {
    method: "POST",
    body: { username: ADMIN_USERNAME, password: ADMIN_PASSCODE },
  });
  const token = login.json.data.accessToken;
  const ok = await call("/admin/auth/me", { token });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.data.user.role, "ADMIN");
  assert.ok(Array.isArray(ok.json.data.user.permissions));

  const forged = await call("/admin/auth/me", {
    token: `${token.slice(0, -3)}abc`,
  });
  assert.equal(forged.status, 401);
});

test("E2E-04 رفض Access Token بجمهور خاطئ (mobile audience على مسار إدارة)", async () => {
  requireServer();
  // رمز مبني يدوياً بنفس السر لكن جمهور مختلف: يجب ألا يُقبل على مسار الإدارة
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      sub: "11111111-1111-4111-8111-111111111111",
      sid: "some-session",
      tv: 0,
      role: "ADMIN",
      typ: "access",
      iss: "qatfa-api",
      aud: "qatfa-mobile",
      jti: "forged",
      iat: nowSec,
      exp: nowSec + 600,
    }),
  ).toString("base64url");
  const secret =
    process.env.JWT_ACCESS_SECRET ||
    process.env.JWT_SECRET ||
    "e2e-test-secret-0123456789-abcdefghij";
  const signature = createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");
  const res = await call("/admin/auth/me", {
    token: `${header}.${payload}.${signature}`,
  });
  assert.equal(res.status, 401);
});

test("E2E-05 logout يمسح الكوكي ويُبطل الجلسة على الخادم", async () => {
  requireServer();
  const login = await call("/admin/auth/login", {
    method: "POST",
    body: { username: ADMIN_USERNAME, password: ADMIN_PASSCODE },
  });
  const value = extractCookieValue(login.setCookie, "qatfa_admin_rt");
  const cookie = `qatfa_admin_rt=${value}`;

  const logout = await call("/admin/auth/logout", { method: "POST", cookie });
  assert.equal(logout.status, 200);
  assert.ok(logout.setCookie.includes("Max-Age=0"));

  // لعن نفس الكوكي المبطّل: يجب أن يفشل
  const refreshAfter = await call("/admin/auth/refresh", {
    method: "POST",
    cookie,
  });
  assert.equal(refreshAfter.status, 401);

  // Idempotent: logout مرة أخرى ناجح
  const again = await call("/admin/auth/logout", { method: "POST", cookie });
  assert.equal(again.status, 200);
});

test("E2E-06 refresh بلا كوكي أو بكوكي غير صالح يُرجع 401", async () => {
  requireServer();
  const noCookie = await call("/admin/auth/refresh", { method: "POST" });
  assert.equal(noCookie.status, 401);
  const forged = await call("/admin/auth/refresh", {
    method: "POST",
    cookie:
      "qatfa_admin_rt=11111111-1111-4111-8111-111111111111.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  });
  assert.equal(forged.status, 401);
});

test("E2E-07 مسار refresh/logout العام لا يكشف وجود الجلسات (استجابة موحدة)", async () => {
  requireServer();
  const res = await call("/auth/refresh", {
    method: "POST",
    body: { refreshToken: "invalid" },
  });
  assert.equal(res.status, 401);
  const logoutUnknown = await call("/auth/logout", {
    method: "POST",
    body: { refreshToken: "invalid" },
  });
  assert.equal(logoutUnknown.status, 200);
  assert.equal(logoutUnknown.json.data.revoked, true);
});

test("E2E-08 المسارات المحمية ترفض الطلبات بلا رمز (401)", async () => {
  requireServer();
  const protectedRoutes = [
    { path: "/auth/sessions", method: "GET" },
    { path: "/auth/logout-all", method: "POST" },
    { path: "/admin/dashboard", method: "GET" },
    { path: "/admin/auth/me", method: "GET" },
  ];
  for (const route of protectedRoutes) {
    const res = await call(route.path, { method: route.method });
    assert.equal(
      res.status,
      401,
      `${route.method} ${route.path} يجب أن يرفض بلا رمز`,
    );
  }
});

test("E2E-09 مسارات اسم المستخدم وكلمة المرور محذوفة نهائياً (الهاتف + OTP فقط)", async () => {
  requireServer();
  const phone = "+967779876543";

  // مسار التسجيل القديم يجب ألا يكون موجوداً
  const reg = await call("/auth/register", {
    method: "POST",
    body: {
      fullName: "زيد علي الهمداني",
      username: "Zaid_Qatfa_2026",
      phoneNumber: phone,
      password: "StrongPassword123!",
    },
  });
  assert.equal(reg.status, 404, "مسار /auth/register يجب أن يكون محذوفاً");

  // مسار تسجيل الدخول بكلمة المرور يجب ألا يكون موجوداً
  const login = await call("/auth/login", {
    method: "POST",
    body: { phoneNumber: phone, password: "StrongPassword123!" },
  });
  assert.equal(login.status, 404, "مسار /auth/login يجب أن يكون محذوفاً");

  // المسار المهجور المسموح هو طلب رمز التحقق برقم الهاتف
  const otp = await call("/auth/request-otp", {
    method: "POST",
    body: { phoneNumber: phone, fullName: "زيد علي الهمداني" },
  });
  assert.equal(otp.status, 200, "طلب OTP برقم الهاتف يجب أن يعمل");
  assert.ok(otp.json.data.retryAfterSeconds >= 0);
});

test("ACCOUNT-E2E-01 رقم الهاتف لا يمكنه إنشاء حسابين: الأول ينجح والثاني يُرفض 409 GO_TO_LOGIN", async () => {
  requireServer();
  const phone = "+967779900011";

  // 1) أول تسجيل: طلب رمز بنية register ثم التحقق → إنشاء الحساب.
  const first = await call("/auth/request-otp", {
    method: "POST",
    body: { phoneNumber: phone, fullName: "حساب أول", mode: "register" },
  });
  assert.equal(first.status, 200);
  assert.match(String(first.json.data.devOtp), /^[0-9]{6}$/);

  const verified = await call("/auth/verify-otp", {
    method: "POST",
    body: { phoneNumber: phone, code: first.json.data.devOtp, fullName: "حساب أول" },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.json.data.isNewUser, true);
  assert.ok(verified.json.data.accessToken);

  // 2) محاولة تسجيل ثانية بنفس الرقم: الرمز يُرسل (المستخدم يملك الهاتف) لكن
  //    التحقق يرفض إنشاء حساب جديد وينصح بالدخول.
  //    الانتظار لتجاوز مهلة إعادة الإرسال (Cooldown = 60 ثانية لكل رقم).
  await new Promise((r) => setTimeout(r, 61000));
  const second = await call("/auth/request-otp", {
    method: "POST",
    body: { phoneNumber: phone, fullName: "حساب ثانٍ", mode: "register" },
  });
  assert.equal(second.status, 200);

  const secondVerify = await call("/auth/verify-otp", {
    method: "POST",
    body: { phoneNumber: phone, code: second.json.data.devOtp, fullName: "حساب ثانٍ" },
  });
  assert.equal(secondVerify.status, 409);
  assert.equal(secondVerify.json.error.code, "GO_TO_LOGIN");
  assert.equal(secondVerify.json.success, false);

  // 3) مسار الدخول العادي يظل يعمل لنفس الرقم.
  await new Promise((r) => setTimeout(r, 61000));
  const loginReq = await call("/auth/request-otp", {
    method: "POST",
    body: { phoneNumber: phone },
  });
  assert.equal(loginReq.status, 200);
  const login = await call("/auth/verify-otp", {
    method: "POST",
    body: { phoneNumber: phone, code: loginReq.json.data.devOtp },
  });
  assert.equal(login.status, 200);
  assert.equal(login.json.data.isNewUser, false);
});

test("ACCOUNT-E2E-02 طلب رمز بنية register لرقم جديد يُنشئ الحساب مرة واحدة فقط (لا تكرار)", async () => {
  requireServer();
  const phone = "+967779900022";

  // 1) طلب رمز بنية تسجيل ثم تحقق كدخول (بدون role) — مقبول لأنه الحساب الجديد
  //    يُنشأ عند أول تحقق ناجح، والنية register لا تُغير عقد الجلسة.
  const first = await call("/auth/request-otp", {
    method: "POST",
    body: { phoneNumber: phone, fullName: "مالك", mode: "register" },
  });
  assert.equal(first.status, 200);
  const created = await call("/auth/verify-otp", {
    method: "POST",
    body: { phoneNumber: phone, code: first.json.data.devOtp },
  });
  assert.equal(created.status, 200);
  assert.equal(created.json.data.isNewUser, true, "أول تحقق ناجح للرقم ينشئ حساباً واحداً");
  const userId = created.json.data.user.id;

  // 2) بعد انتظار الـ cooldown: رمز بتسجيل نفس الرقم ثم تحقق (أي نية) → ملابس 409.
  await new Promise((r) => setTimeout(r, 61000));
  const second = await call("/auth/request-otp", {
    method: "POST",
    body: { phoneNumber: phone, fullName: "مالك٢", mode: "register" },
  });
  assert.equal(second.status, 200);
  const hijack = await call("/auth/verify-otp", {
    method: "POST",
    body: { phoneNumber: phone, code: second.json.data.devOtp },
  });
  assert.equal(hijack.status, 409, "يجب منع تغيير الشاشة بعد طلب رمز التسجيل");
  assert.equal(hijack.json.error.code, "GO_TO_LOGIN");

  // 3) المسار الصحيح: الدخول بعد الانتظار يُعيد نفس الحساب دون تكرار.
  await new Promise((r) => setTimeout(r, 61000));
  const loginReq = await call("/auth/request-otp", {
    method: "POST",
    body: { phoneNumber: phone },
  });
  assert.equal(loginReq.status, 200);
  const login = await call("/auth/verify-otp", {
    method: "POST",
    body: { phoneNumber: phone, code: loginReq.json.data.devOtp },
  });
  assert.equal(login.status, 200);
  assert.equal(login.json.data.isNewUser, false);
  assert.equal(login.json.data.user.id, userId, "نفس الحساب ولا إنشاء ثاني");
});
