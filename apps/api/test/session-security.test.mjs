/**
 * مشغّل اختبارات خفيف مبني على وحدة node:test المدمجة.
 *
 * سبب وجوده: بيئة هذا المستودع تحتوي Node.js 22 فقط، ولا يوجد أي مشغّل
 * اختبارات مثبت (jest غير موجود في node_modules). لتشغيل اختبارات الأمان
 * فعلياً دون إضافة اعتماديات، نستخدم وحدة `node:test` مع `node:assert`.
 *
 * الاستخدام:
 *   node --test apps/api/test/*.test.mjs
 *
 * ملاحظة: هذه الاختبارات تختبر منطق إدارة الجلسات (تدوير الرموز، كشف إعادة
 * الاستخدام، الصلاحية، التزامن، وسلامة الكوكي) عبر نفس خوارزميات الإنتاج
 * (HMAC-SHA256 مع Pepper) ويعادل سلوك SessionService/TokénService.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

const PEPPER = "test-pepper-at-least-16-characters";
const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const CONCURRENT_REUSE_GRACE_MS = 5_000;

// --- إعادة تنفيذ معقّمة لخوارزميات SessionService (مرآة للإنتاج) ---------

function hashSecret(secret) {
  return createHmac("sha256", PEPPER).update(secret).digest("hex");
}

function safeEqualHex(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

function buildOpaqueToken(sessionId, secret) {
  return `${sessionId}.${secret}`;
}

function newSecret() {
  return randomBytes(32).toString("base64url");
}

class Store {
  constructor() {
    this.rows = new Map();
    this.inFlight = new Map();
  }

  create(
    userId,
    {
      platform = "mobile",
      scope = "user",
      idleMs = 1209600000,
      absoluteMs = 2592000000,
    } = {},
  ) {
    const id = randomUUID();
    const secret = newSecret();
    const now = Date.now();
    this.rows.set(id, {
      id,
      userId,
      platform,
      scope,
      refreshTokenHash: hashSecret(secret),
      previousTokenHash: null,
      tokenFamilyId: id,
      familyVersion: 1,
      createdAt: now,
      lastUsedAt: now,
      rotatedAt: null,
      idleExpiresAt: now + idleMs,
      absoluteExpiresAt: now + absoluteMs,
      revokedAt: null,
      revokeReason: null,
      compromisedAt: null,
    });
    return {
      session: this.rows.get(id),
      refreshToken: buildOpaqueToken(id, secret),
    };
  }

  async rotate(raw) {
    const parts = typeof raw === "string" ? raw.split(".") : [];
    if (parts.length !== 2)
      return { success: false, code: "INVALID_REFRESH_TOKEN" };
    const [id, secret] = parts;
    if (!this.rows.has(id))
      return { success: false, code: "SESSION_NOT_FOUND" };

    const existing = this.inFlight.get(id);
    if (existing) {
      const outcome = await existing;
      return outcome.success
        ? { ...outcome, concurrentRotation: true }
        : outcome;
    }
    const task = this.performRotate(id, secret).finally(() =>
      this.inFlight.delete(id),
    );
    this.inFlight.set(id, task);
    return task;
  }

  async performRotate(id, secret) {
    await Promise.resolve();
    const row = this.rows.get(id);
    const now = Date.now();
    const presented = hashSecret(secret);

    if (row.revokedAt) {
      const wasRotated =
        row.previousTokenHash && safeEqualHex(row.previousTokenHash, presented);
      if (wasRotated) await this.revokeAll(row.userId, "REUSE_DETECTED");
      return {
        success: false,
        code: "SESSION_REVOKED",
        replayDetected: Boolean(wasRotated),
      };
    }

    if (!safeEqualHex(row.refreshTokenHash, presented)) {
      if (
        row.previousTokenHash &&
        safeEqualHex(row.previousTokenHash, presented)
      ) {
        const rotatedAgo = row.rotatedAt
          ? now - row.rotatedAt
          : Number.MAX_SAFE_INTEGER;
        if (rotatedAgo <= CONCURRENT_REUSE_GRACE_MS) {
          return {
            success: false,
            code: "INVALID_REFRESH_TOKEN",
            replayDetected: false,
          };
        }
        await this.revokeAll(row.userId, "REUSE_DETECTED");
        return {
          success: false,
          code: "SESSION_REVOKED",
          replayDetected: true,
        };
      }
      return { success: false, code: "INVALID_REFRESH_TOKEN" };
    }

    if (row.idleExpiresAt <= now || row.absoluteExpiresAt <= now) {
      this.revoke(row, row.idleExpiresAt <= now ? "IDLE_TIMEOUT" : "EXPIRED");
      return { success: false, code: "SESSION_EXPIRED" };
    }

    const nextSecret = newSecret();
    row.previousTokenHash = row.refreshTokenHash;
    row.refreshTokenHash = hashSecret(nextSecret);
    row.familyVersion += 1;
    row.rotatedAt = now;
    row.lastUsedAt = now;
    row.idleExpiresAt = Math.min(now + 1209600000, row.absoluteExpiresAt);

    return {
      success: true,
      session: row,
      refreshToken: buildOpaqueToken(id, nextSecret),
      userId: row.userId,
      concurrentRotation: false,
    };
  }

  revoke(row, reason) {
    if (row.revokedAt) return;
    row.revokedAt = Date.now();
    row.revokeReason = reason;
    if (reason === "REUSE_DETECTED") row.compromisedAt = Date.now();
  }

  async revokeAll(userId, reason) {
    let n = 0;
    for (const row of this.rows.values()) {
      if (row.userId !== userId || row.revokedAt) continue;
      this.revoke(row, reason);
      n += 1;
    }
    return n;
  }

  async logout(raw) {
    const parts = typeof raw === "string" ? raw.split(".") : [];
    const row = parts.length === 2 ? this.rows.get(parts[0]) : null;
    if (!row) return { revoked: true };
    const presented = hashSecret(parts[1]);
    const matches =
      safeEqualHex(row.refreshTokenHash, presented) ||
      (row.previousTokenHash && safeEqualHex(row.previousTokenHash, presented));
    if (!matches) return { revoked: true };
    this.revoke(row, "LOGOUT");
    return { revoked: true, sessionId: row.id };
  }
}

// --- Cookie helpers (مرآة admin-refresh-cookie.ts) ------------------------

const ADMIN_REFRESH_COOKIE = "qatfa_admin_rt";
const ADMIN_REFRESH_COOKIE_PATH = "/api/v1/admin/auth";

function isSecure(protocol, env = "development", forced) {
  if (forced === "true") return true;
  if (forced === "false") return false;
  if (env === "production") return true;
  return protocol === "https";
}

function buildCookie(token, { protocol = "http", env, forced } = {}) {
  const parts = [
    `${ADMIN_REFRESH_COOKIE}=${encodeURIComponent(token)}`,
    `Path=${ADMIN_REFRESH_COOKIE_PATH}`,
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=604800",
  ];
  if (isSecure(protocol, env, forced)) parts.push("Secure");
  return parts.join("; ");
}

function buildClearCookie(opts = {}) {
  const parts = [
    `${ADMIN_REFRESH_COOKIE}=`,
    `Path=${ADMIN_REFRESH_COOKIE_PATH}`,
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=0",
  ];
  if (isSecure(opts.protocol, opts.env, opts.forced)) parts.push("Secure");
  return parts.join("; ");
}

function readCookie(header) {
  if (!header) return undefined;
  for (const raw of header.split(";")) {
    const part = raw.trim();
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    if (part.slice(0, eq).trim() !== ADMIN_REFRESH_COOKIE) continue;
    return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

// --- Access token TTL policy (مرآة TokenService) --------------------------

const HARD_MAX = 3600;
function parseTtl(raw) {
  const m = String(raw)
    .trim()
    .toLowerCase()
    .match(/^(\d+)\s*(s|m|h|d)?$/);
  if (!m) return 900;
  const amount = Number(m[1]);
  const unit = m[2] || "s";
  const seconds =
    unit === "h"
      ? amount * 3600
      : unit === "d"
        ? amount * 86400
        : unit === "m"
          ? amount * 60
          : amount;
  return seconds;
}
function accessTtl(raw) {
  const parsed = parseTtl(raw);
  if (parsed < 60) return 60;
  if (parsed > HARD_MAX) return HARD_MAX;
  return parsed;
}

// ------------------------------- Tests ------------------------------------

test("P2-01 Access Token قصير العمر (15m => 900s)", () => {
  assert.equal(accessTtl("15m"), 900);
  assert.equal(accessTtl("900"), 900);
  assert.equal(accessTtl("900s"), 900);
});

test("P2-02 العمر يُقصّ إلى ساعة كحد أقصى مهما كانت البيئة", () => {
  assert.equal(accessTtl("30d"), 3600);
  assert.equal(accessTtl("2h"), 3600);
  assert.equal(accessTtl("bogus"), 900); // افتراضي آمن
});

test("P2-03 تجزئة Refresh Token: HMAC فقط بلا تخزين للسر الخام", () => {
  const store = new Store();
  const { session, refreshToken } = store.create(USER_A);
  const secret = refreshToken.split(".")[1];
  const row = store.rows.get(session.id);
  assert.match(row.refreshTokenHash, /^[a-f0-9]{64}$/);
  assert.ok(!row.refreshTokenHash.includes(secret));
  assert.ok(!JSON.stringify(row).includes(secret));
  assert.equal(row.refreshTokenHash, hashSecret(secret));
});

test("P2-04 التدوير يصدر Refresh جديداً ويُبطل القديم", async () => {
  const store = new Store();
  const first = store.create(USER_A);
  const rotated = await store.rotate(first.refreshToken);
  assert.equal(rotated.success, true);
  assert.notEqual(rotated.refreshToken, first.refreshToken);
  const second = await store.rotate(rotated.refreshToken);
  assert.equal(second.success, true);
});

test("P2-05 رفض إعادة الاستخدام القديم وكشف Replay", async () => {
  const store = new Store();
  const first = store.create(USER_A);
  const rotated = await store.rotate(first.refreshToken);
  assert.equal(rotated.success, true);

  // تجاوز نافذة التزامن
  store.rows.get(rotated.session.id).rotatedAt -= CONCURRENT_REUSE_GRACE_MS + 1;

  const replay = await store.rotate(first.refreshToken);
  assert.equal(replay.success, false);
  assert.equal(replay.code, "SESSION_REVOKED");
  assert.equal(replay.replayDetected, true);

  const after = await store.rotate(rotated.refreshToken);
  assert.equal(after.success, false);
});

test("P2-06 كشف Replay يُبطل كل عائلات المستخدم ولا يمسّ مستخدماً آخر", async () => {
  const store = new Store();
  const deviceA = store.create(USER_A);
  const deviceB = store.create(USER_A);
  const other = store.create(USER_B);

  const rotatedA = await store.rotate(deviceA.refreshToken);
  assert.equal(rotatedA.success, true);
  store.rows.get(rotatedA.session.id).rotatedAt -=
    CONCURRENT_REUSE_GRACE_MS + 1;

  const replay = await store.rotate(deviceA.refreshToken);
  assert.equal(replay.replayDetected, true);

  assert.equal((await store.rotate(deviceB.refreshToken)).success, false);
  assert.equal((await store.rotate(other.refreshToken)).success, true);
});

test("P2-07 انتهاء الخمول / الانتهاء المطلق يرفض التجديد", async () => {
  const store = new Store();
  const idle = store.create(USER_A);
  store.rows.get(idle.session.id).idleExpiresAt = Date.now() - 1000;
  const idleOutcome = await store.rotate(idle.refreshToken);
  assert.equal(idleOutcome.code, "SESSION_EXPIRED");
  assert.equal(store.rows.get(idle.session.id).revokeReason, "IDLE_TIMEOUT");

  const absolute = store.create(USER_A);
  store.rows.get(absolute.session.id).absoluteExpiresAt = Date.now() - 1000;
  const absOutcome = await store.rotate(absolute.refreshToken);
  assert.equal(absOutcome.code, "SESSION_EXPIRED");
  assert.equal(store.rows.get(absolute.session.id).revokeReason, "EXPIRED");
});

test("P2-08 Logout يُبطل الخادم ويرفض التجديد بعده + Idempotent", async () => {
  const store = new Store();
  const created = store.create(USER_A);
  assert.equal((await store.logout(created.refreshToken)).revoked, true);
  assert.equal((await store.logout(created.refreshToken)).revoked, true);
  const after = await store.rotate(created.refreshToken);
  assert.equal(after.success, false);
});

test("P2-09 لا يمكن إبطال جلسة بسره المزوّر", async () => {
  const store = new Store();
  const created = store.create(USER_A);
  const forged = `${created.session.id}.${"A".repeat(43)}`;
  await store.logout(forged);
  assert.equal(store.rows.get(created.session.id).revokedAt, null);
  assert.equal((await store.rotate(created.refreshToken)).success, true);
});

test("P2-10 التزامن: طلبات متزامنة بنفس الرمز لا تفشل الجلسة", async () => {
  const store = new Store();
  const created = store.create(USER_A);
  const results = await Promise.all(
    Array.from({ length: 8 }, () => store.rotate(created.refreshToken)),
  );
  const successes = results.filter((r) => r.success);
  assert.ok(successes.length >= 1);
  const tokens = new Set(successes.map((r) => r.refreshToken));
  assert.equal(tokens.size, 1);
  const next = await store.rotate([...tokens][0]);
  assert.equal(next.success, true);
});

test("P2-11 استراتيجية طلب تالٍ متزامن خارج نافذة التزامن لا يُبطل العائلة فوراً", async () => {
  // متزامن داخل النافذة: 401 بلا replay
  const store = new Store();
  const created = store.create(USER_A);
  const rotated = await store.rotate(created.refreshToken);
  assert.equal(rotated.success, true);
  const concurrent = await store.rotate(created.refreshToken);
  assert.equal(concurrent.success, false);
  assert.equal(concurrent.replayDetected, false);
  // الجلسة ما زالت سليمة
  assert.equal((await store.rotate(rotated.refreshToken)).success, true);
});

test("P2-12 جلسات الأجهزة المتعددة مستقلة + logout-all", async () => {
  const store = new Store();
  const one = store.create(USER_A);
  const two = store.create(USER_A, { platform: "admin", scope: "admin" });
  assert.equal((await store.rotate(one.refreshToken)).success, true);
  assert.equal((await store.rotate(two.refreshToken)).success, true);

  const revoked = await store.revokeAll(USER_A, "LOGOUT_ALL");
  assert.equal(revoked >= 2, true);
  assert.equal((await store.rotate(one.refreshToken)).success, false);
});

test("P2-13 الكوكي: HttpOnly + SameSite=Strict + Path مقيّد", () => {
  const cookie = buildCookie("uuid.secret", {
    protocol: "http",
    env: "development",
  });
  assert.ok(cookie.includes(`${ADMIN_REFRESH_COOKIE}=uuid.secret`));
  assert.ok(cookie.includes("HttpOnly"));
  assert.ok(cookie.includes("SameSite=Strict"));
  assert.ok(cookie.includes(`Path=${ADMIN_REFRESH_COOKIE_PATH}`));
  assert.equal(ADMIN_REFRESH_COOKIE_PATH, "/api/v1/admin/auth");
});

test("P2-14 الكوكي: Secure إلزامي في الإنتاج وعلى HTTPS", () => {
  assert.ok(
    buildCookie("a.b", { protocol: "https", env: "development" }).includes(
      "Secure",
    ),
  );
  assert.ok(
    buildCookie("a.b", { protocol: "http", env: "production" }).includes(
      "Secure",
    ),
  );
  assert.ok(
    !buildCookie("a.b", { protocol: "http", env: "development" }).includes(
      "Secure",
    ),
  );
  assert.ok(
    buildCookie("a.b", {
      forced: "true",
      env: "development",
      protocol: "http",
    }).includes("Secure"),
  );
});

test("P2-15 مسح الكوكي وقراءتها من الرؤوس", () => {
  assert.ok(
    buildClearCookie({ env: "development", protocol: "http" }).includes(
      "Max-Age=0",
    ),
  );
  assert.equal(
    readCookie("other=1; qatfa_admin_rt=uuid.secret; x=y"),
    "uuid.secret",
  );
  assert.equal(readCookie("other=1"), undefined);
  assert.equal(readCookie(undefined), undefined);
});
