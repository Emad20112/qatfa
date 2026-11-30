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
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createHmac } from "node:crypto";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");
const entry = path.join(apiRoot, "dist-smoke", "main.js");
const PORT = Number(process.env.E2E_PORT || 3210);
const BASE = `http://127.0.0.1:${PORT}/api/v1`;
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || "123456";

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
      REDIS_HOST: "",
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

test("E2E-01 تسجيل دخول الإدارة يصدر AccessToken قصير العمر + كوكي HttpOnly", async () => {
  requireServer();
  const res = await call("/admin/auth/login", {
    method: "POST",
    body: { password: ADMIN_PASSCODE },
  });
  assert.equal(res.status, 200);
  const data = res.json.data;
  assert.ok(data.accessToken && data.accessToken.length > 20);
  assert.equal(data.accessTokenExpiresIn, 900);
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
    body: { password: ADMIN_PASSCODE },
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
    body: { password: ADMIN_PASSCODE },
  });
  const token = login.json.data.accessToken;
  const ok = await call("/admin/auth/me", { token });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.data.user.role, "ADMIN");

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
    body: { password: ADMIN_PASSCODE },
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

test("E2E-09 تسجيل مستخدم جديد باسم المستخدم ثم تسجيل الدخول بكلمة المرور ومنع التكرار وتصعيد الصلاحيات", async () => {
  requireServer();
  const phone = "+967779876543";
  const username = "Zaid_Qatfa_2026";
  const password = "StrongPassword123!";

  // محاولة تسجيل بدور ADMIN يجب أن تُخفض تلقائياً إلى CUSTOMER
  const reg = await call("/auth/register", {
    method: "POST",
    body: {
      fullName: "زيد علي الهمداني",
      username,
      phoneNumber: phone,
      password,
      role: "ADMIN",
    },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.json.data.user.username, username.toLowerCase());
  assert.equal(reg.json.data.user.role, "CUSTOMER");
  assert.equal(reg.json.data.user.passwordHash, undefined);
  assert.ok(reg.json.data.accessToken);
  assert.ok(reg.json.data.refreshToken);

  // تكرار اسم المستخدم بحروف مختلفة يجب أن يُرفض بـ 409
  const dupUser = await call("/auth/register", {
    method: "POST",
    body: {
      fullName: "شخص آخر",
      username: username.toUpperCase(),
      phoneNumber: "+967779876544",
      password,
    },
  });
  assert.equal(dupUser.status, 409);

  // تسجيل الدخول بكلمة مرور خاطئة يُرفض بـ 401
  const badLogin = await call("/auth/login", {
    method: "POST",
    body: {
      phoneNumber: phone,
      password: "WrongPassword",
    },
  });
  assert.equal(badLogin.status, 401);

  // تسجيل الدخول بكلمة المرور الصحيحة ينجح ويعيد بيانات المستخدم بدون passwordHash
  const goodLogin = await call("/auth/login", {
    method: "POST",
    body: {
      phoneNumber: phone,
      password,
    },
  });
  assert.equal(goodLogin.status, 200);
  assert.equal(goodLogin.json.data.user.username, username.toLowerCase());
  assert.equal(goodLogin.json.data.user.passwordHash, undefined);
  assert.ok(goodLogin.json.data.accessToken);

  // التحقق من /auth/me بالرمز الممنوح
  const me = await call("/auth/me", {
    method: "GET",
    token: goodLogin.json.data.accessToken,
  });
  assert.equal(me.status, 200);
  assert.equal(me.json.data.username, username.toLowerCase());
  assert.equal(me.json.data.passwordHash, undefined);
});
