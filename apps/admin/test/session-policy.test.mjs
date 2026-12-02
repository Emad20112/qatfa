import test from "node:test";
import assert from "node:assert/strict";

import {
  classifyStatus,
  createSingleFlight,
  hasAdminPermission,
  isAuthEndpoint,
  isAuthorizedAdminSession,
  resolvePhase,
  shouldRefreshProactively,
} from "../.test-build/services/session-policy.js";

test("A-01 لا تجديد استباقي بلا رمز أو بلا موعد انتهاء", () => {
  assert.equal(shouldRefreshProactively({ accessToken: null, expiresAt: null }), false);
  assert.equal(
    shouldRefreshProactively({ accessToken: "t", expiresAt: null }, 1000),
    false,
  );
});

test("A-02 تجديد استباقي عندما يتبقى 30 ثانية أو أقل", () => {
  const now = 1_000_000;
  assert.equal(
    shouldRefreshProactively({ accessToken: "t", expiresAt: now + 20_000 }, now),
    true,
  );
  assert.equal(
    shouldRefreshProactively({ accessToken: "t", expiresAt: now + 10 * 60_000 }, now),
    false,
  );
});

test("A-03 403 لا يُصنَّف كـ 401 (لا تجديد لرفض الصلاحيات)", () => {
  assert.equal(classifyStatus(401), "refresh");
  assert.equal(classifyStatus(403), "forbidden");
  assert.equal(classifyStatus(200), "none");
  assert.equal(classifyStatus(500), "fatal");
});

test("A-04 مسارات المصادقة لا تخضع لإعادة المحاولة", () => {
  assert.equal(isAuthEndpoint("/admin/auth/refresh"), true);
  assert.equal(isAuthEndpoint("/admin/auth/login"), true);
  assert.equal(isAuthEndpoint("/admin/dashboard"), false);
});

test("A-05 وضع initializing يمنع عرض الصفحات قبل التحقق", () => {
  assert.equal(resolvePhase(false, false), "initializing");
  assert.equal(resolvePhase(false, true), "initializing");
  assert.equal(resolvePhase(true, false), "unauthenticated");
  assert.equal(resolvePhase(true, true), "authenticated");
});

test("A-06 Single-Flight: طلبات متزامنة تنفذ مهمة واحدة فقط", async () => {
  let runs = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const flight = createSingleFlight(async () => {
    runs += 1;
    await gate;
    return "token";
  });

  const pending = [flight(), flight(), flight(), flight()];
  release();
  const results = await Promise.all(pending);
  assert.equal(runs, 1);
  assert.deepEqual(results, ["token", "token", "token", "token"]);
});

test("A-07 Single-Flight يسمح بمحاولة جديدة بعد اكتمال الأولى", async () => {
  let runs = 0;
  const flight = createSingleFlight(async () => {
    runs += 1;
    return runs;
  });
  assert.equal(await flight(), 1);
  assert.equal(await flight(), 2);
  assert.equal(runs, 2);
});

test("A-08 التحقق من هوية المستخدم الإداري ونشاطه وصلاحياته", () => {
  assert.equal(isAuthorizedAdminSession(null), false);
  assert.equal(
    isAuthorizedAdminSession({
      id: "1",
      role: "CUSTOMER",
      isActive: true,
      permissions: ["dashboard:view"],
    }),
    false,
  );
  assert.equal(
    isAuthorizedAdminSession({
      id: "1",
      role: "ADMIN",
      isActive: false,
      permissions: ["dashboard:view"],
    }),
    false,
  );
  assert.equal(
    isAuthorizedAdminSession({
      id: "1",
      role: "ADMIN",
      isActive: true,
      permissions: [],
    }),
    false,
  );
  const adminUser = {
    id: "1",
    role: "ADMIN",
    isActive: true,
    permissions: ["dashboard:view", "settings:manage"],
  };
  const moderatorUser = {
    id: "2",
    role: "MODERATOR",
    isActive: true,
    permissions: ["dashboard:view"],
  };
  assert.equal(isAuthorizedAdminSession(adminUser), true);
  assert.equal(hasAdminPermission(adminUser, "settings:manage"), true);
  assert.equal(hasAdminPermission(moderatorUser, "dashboard:view"), true);
  assert.equal(hasAdminPermission(moderatorUser, "settings:manage"), false);
});
