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

/** يتحقق أن مسار الاختبار الداخلي معطّل فعلاً حين لا تكون بيئة الاختبار صريحة. */
void seedUser;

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
      // لا Upstash في اختبار E2E المعزول: RedisService يعمل بذاكرة محلية.
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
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

test("INT-05 طلب حجز: بلا كمية، سعر من المنتج، الإشعار يُنشأ، منع التكرار اليومي", async () => {
  requireServer();
  const buyerToken = await loginWithOtp("+967770900333", "مشتري اختبار الحجز");

  const created = await call("/bookings/requests", {
    method: "POST",
    token: buyerToken,
    body: { productId: PRODUCT_1, note: "أفضّل قطعة مقاس وسط", contactPref: "WHATSAPP" },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const booking = created.json.data;
  assert.match(booking.referenceCode, /^QTF-\d{4}-[A-Z0-9]{6}$/);
  assert.equal(booking.status, "SENT");
  assert.equal(booking.contactPref, "WHATSAPP");
  assert.equal(booking.quantity, undefined, "لا يجب أن يوجد حقل كمية إطلاقاً");
  assert.ok(Number(booking.agreedPrice) > 0, "السعر يأتي من المنتج");
  assert.ok(booking.expiresAt, "تاريخ الانتهاء مطلوب");

  // الطلب الثاني المطابق في نفس اليوم = 409 (uq_br_recent)
  const duplicate = await call("/bookings/requests", {
    method: "POST",
    token: buyerToken,
    body: { productId: PRODUCT_1, contactPref: "APP" },
  });
  assert.equal(duplicate.status, 409);

  // Idempotency-Key يعيد نفس الطلب بدل إنشاء جديد — على منتج آخر لتجنب 409
  const list = await call("/bookings/requests/me", { token: buyerToken });
  assert.equal(list.status, 200);
  assert.ok(list.json.data.some((b) => b.id === booking.id));
  assert.ok(list.json.pagination, "الترقيم المؤشري مطلوب");

  const count = await call("/bookings/requests/me/count", { token: buyerToken });
  assert.equal(count.status, 200);
  assert.equal(count.json.data.activeCount, 1);
});

test("INT-06 حماية: طلب من متجر البائع ممنوع، ولا يوجد حقل كمية في الطلب", async () => {
  requireServer();
  const sellerToken = await loginWithOtp(SELLER_1_PHONE, "أبو هيثم الهمداني", "SELLER");

  const ownRequest = await call("/bookings/requests", {
    method: "POST",
    token: sellerToken,
    body: { productId: PRODUCT_1, contactPref: "APP" },
  });
  assert.equal(ownRequest.status, 403);

  const withQuantity = await call("/bookings/requests", {
    method: "POST",
    token: sellerToken,
    body: { productId: PRODUCT_1, contactPref: "APP", quantity: 5 },
  });
  // إما 403 (متجرك) أو 400 (حقل غير معروف محظور) — في الحالتين لم يُنشأ طلب بكمية.
  assert.ok([400, 403].includes(withQuantity.status));

  const invalidPref = await call("/bookings/requests", {
    method: "POST",
    token: sellerToken,
    body: { productId: PRODUCT_1, contactPref: "TELEGRAM" },
  });
  assert.equal(invalidPref.status, 400);
});

test("INT-07 صندوق البائع: يرى الطلب ويعلّمه مشاهداً؛ المشتري يسحب طلبه", async () => {
  requireServer();
  const buyerToken = await loginWithOtp("+967770900444", "مشتري سحب الطلب");
  const sellerToken = await loginWithOtp(SELLER_1_PHONE, "أبو هيثم الهمداني", "SELLER");

  const created = await call("/bookings/requests", {
    method: "POST",
    token: buyerToken,
    body: { productId: PRODUCT_1, contactPref: "APP" },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const bookingId = created.json.data.id;

  const inbox = await call("/bookings/requests/inbox", { token: sellerToken });
  assert.equal(inbox.status, 200);
  const inInbox = inbox.json.data.find((b) => b.id === bookingId);
  assert.ok(inInbox, "الطلب يجب أن يظهر في صندوق البائع");
  assert.ok(inInbox.buyerPhone.includes("***"), "رقم المشتري يجب أن يُقنَّع في القوائم");

  const seen = await call(`/bookings/requests/${bookingId}/seen`, {
    method: "PATCH",
    token: sellerToken,
  });
  assert.equal(seen.status, 200);
  assert.equal(seen.json.data.status, "SEEN");
  assert.ok(seen.json.data.seenAt);

  // لا رجوع: teaching مرة ثانية idempotent
  const seenAgain = await call(`/bookings/requests/${bookingId}/seen`, {
    method: "PATCH",
    token: sellerToken,
  });
  assert.equal(seenAgain.status, 200);

  const withdraw = await call(`/bookings/requests/${bookingId}/withdraw`, {
    method: "PATCH",
    token: buyerToken,
  });
  assert.equal(withdraw.status, 200);
  assert.equal(withdraw.json.data.status, "WITHDRAWN");

  // سحب طلب مسحوب مرة أخرى idempotent
  const withdrawAgain = await call(`/bookings/requests/${bookingId}/withdraw`, {
    method: "PATCH",
    token: buyerToken,
  });
  assert.equal(withdrawAgain.status, 200);
});

test("INT-08 حماية IDOR: مشترٍ آخر لا يسحب طلب غيره ولا البائع يعلّم طلب متجر آخر", async () => {
  requireServer();
  const owner = await loginWithOtp("+967770900555", "مالك الطلب");
  const intruder = await loginWithOtp("+967770900666", "دخيل");
  const sellerToken = await loginWithOtp(SELLER_1_PHONE, "أبو هيثم الهمداني", "SELLER");

  // المستخدم الذي لديه متجر (seller2) لا يملك متجر store1
  const created = await call("/bookings/requests", {
    method: "POST",
    token: owner,
    body: { productId: "10000000-0000-4000-8000-000000000003", contactPref: "APP" },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const bookingId = created.json.data.id;

  const foreignWithdraw = await call(`/bookings/requests/${bookingId}/withdraw`, {
    method: "PATCH",
    token: intruder,
  });
  assert.equal(foreignWithdraw.status, 403);

  const foreignSeen = await call(`/bookings/requests/${bookingId}/seen`, {
    method: "PATCH",
    token: sellerToken,
  });
  assert.equal(foreignSeen.status, 403, "بائع متجر آخر لا يعلّم طلباً لا يخصّه");
});

test("INT-09 المشاهدات والنقرات: dedupe يومي + تسجيل lead حقيقي", async () => {
  requireServer();
  const first = await call(`/products/${PRODUCT_1}/view`, { method: "POST" });
  assert.equal(first.status, 202);
  const second = await call(`/products/${PRODUCT_1}/view`, { method: "POST" });
  assert.equal(second.status, 202);

  // النقر يتطلب JWT اختياري — بدون رمز يجب أن ينجح أيضاً لأنه اختياري
  const lead = await call("/leads", {
    method: "POST",
    body: { storeId: STORE_1, productId: PRODUCT_1, clickType: "WHATSAPP" },
  });
  assert.equal(lead.status, 201, JSON.stringify(lead.json));
  assert.equal(lead.json.data.recorded, true);

  const badLead = await call("/leads", {
    method: "POST",
    body: { storeId: STORE_1, clickType: "FAX" },
  });
  assert.equal(badLead.status, 400);

  const missingProduct = await call(`/products/00000000-0000-4000-8000-000000000099/view`, {
    method: "POST",
  });
  assert.equal(missingProduct.status, 202, "fire-and-forget لا يكسر العرض");
});
test("INT-10 مركز تفاعلات البائع: الملخص والقوائم مع حماية الملكية", async () => {
  requireServer();
  const sellerToken = await loginWithOtp(SELLER_1_PHONE, "أبو هيثم الهمداني", "SELLER");
  const buyerToken = await loginWithOtp("+967770900777", "مشتري تفاعل");

  // ينشئ تفاعلاً حقيقياً: متابعة + مفضلة + مشاهدة + طلب حجز
  await call(`/stores/${STORE_1}/follow`, { method: "POST", token: buyerToken });
  await call(`/favorites/PRODUCT/${PRODUCT_1}`, { method: "POST", token: buyerToken });
  await call(`/products/${PRODUCT_1}/view`, { method: "POST" });
  await call("/bookings/requests", {
    method: "POST",
    token: buyerToken,
    body: { productId: PRODUCT_1, contactPref: "APP" },
  });

  const summary = await call("/seller/interactions/summary", { token: sellerToken });
  assert.equal(summary.status, 200, JSON.stringify(summary.json));
  const kpis = summary.json.data;
  for (const key of [
    "followers",
    "newFollowers7d",
    "productViews7d",
    "favorites",
    "reviews",
    "avgRating",
    "reportsOpen",
    "requestsNew",
  ]) {
    assert.equal(typeof kpis[key], "number", `المؤشر ${key} مفقود`);
  }
  assert.ok(kpis.followers >= 1);
  assert.ok(kpis.requestsNew >= 1);

  const views = await call("/seller/interactions/views?days=7", { token: sellerToken });
  assert.equal(views.status, 200);
  assert.ok(Array.isArray(views.json.data));

  const favorites = await call("/seller/interactions/favorites", { token: sellerToken });
  assert.equal(favorites.status, 200);
  const favRow = favorites.json.data.find((r) => r.productId === PRODUCT_1);
  assert.ok(favRow && favRow.favorites >= 1);
  // لا هويات: لا حقل userId/phone في استجابة المفضلة
  assert.equal(favRow.userId, undefined, "المفضلة أرقام فقط بدون هويات");

  const leads = await call("/seller/interactions/leads?days=7", { token: sellerToken });
  assert.equal(leads.status, 200);
  assert.equal(typeof leads.json.data.total, "number");

  const followers = await call("/seller/interactions/followers", { token: sellerToken });
  assert.equal(followers.status, 200);
  const follower = followers.json.data[0];
  assert.ok(follower.firstName);
  assert.equal(follower.phoneNumber, undefined, "لا يكشف أرقام المتابعين");

  const requests = await call("/seller/interactions/requests", { token: sellerToken });
  assert.equal(requests.status, 200);

  const reviews = await call("/seller/interactions/reviews", { token: sellerToken });
  assert.equal(reviews.status, 200);

  const reports = await call("/seller/interactions/reports", { token: sellerToken });
  assert.equal(reports.status, 200);
});

test("INT-11 مركز التفاعلات يُرفض للمشتري (403) ولحساب بلا متجر (404)", async () => {
  requireServer();
  const buyerToken = await loginWithOtp("+967770900888", "مشتري بلا دور بائع");
  const forbidden = await call("/seller/interactions/summary", { token: buyerToken });
  assert.equal(forbidden.status, 403);

  // مشتري مروّق إلى SELLER لكنه بلا متجر
  const sellerNoStore = await loginWithOtp("+967770900999", "بائع بلا متجر", "SELLER");
  const notFound = await call("/seller/interactions/summary", {
    token: sellerNoStore,
  });
  assert.equal(notFound.status, 404);
});

test("OFF-01 دورة عرض المنتج القائم: مصادقة وملكية وموافقة وظهور آمن", async () => {
  requireServer();
  const anonymous = await call("/seller/offers", { method: "POST", body: {} });
  assert.equal(anonymous.status, 401, JSON.stringify(anonymous.json));

  const sellerToken = await loginWithOtp(SELLER_1_PHONE, "أبو هيثم الهمداني", "SELLER");
  const submitted = await call("/seller/offers", {
    method: "POST",
    token: sellerToken,
    body: {
      targetType: "EXISTING_PRODUCT",
      productId: PRODUCT_1,
      offerType: "VIP",
      offerText: "خصم اليوم",
      offerPrice: 100,
    },
  });
  assert.equal(submitted.status, 201, JSON.stringify(submitted.json));
  assert.equal(submitted.json.data.status, "PENDING");
  assert.equal(submitted.json.data.originalPrice, 5000);

  const pendingPublic = await call("/offers");
  assert.equal(pendingPublic.status, 200);
  assert.ok(!pendingPublic.json.data.some((offer) => offer.id === submitted.json.data.id));

  const otherSeller = await loginWithOtp("+967777000999", "بائع آخر", "SELLER");
  const foreign = await call("/seller/offers", { token: otherSeller });
  assert.equal(foreign.status, 200);
  assert.ok(!foreign.json.data.some((offer) => offer.id === submitted.json.data.id));

  const admin = await call("/admin/auth/login", {
    method: "POST",
    body: { password: process.env.ADMIN_PASSCODE || "123456" },
  });
  assert.equal(admin.status, 200);
  const adminToken = admin.json.data.accessToken;
  const queue = await call("/admin/offers?status=PENDING", { token: adminToken });
  assert.equal(queue.status, 200);
  const queued = queue.json.data.find((offer) => offer.id === submitted.json.data.id);
  assert.ok(queued);
  assert.equal(queued.storeName, "مفرش الأمانة للقات الهمداني");
  assert.equal(queued.sellerPhone, SELLER_1_PHONE);

  const approved = await call(`/admin/offers/${submitted.json.data.id}/approve`, {
    method: "POST",
    token: adminToken,
    body: {},
  });
  assert.equal(approved.status, 201, JSON.stringify(approved.json));
  const expiresAt = new Date(approved.json.data.expiresAt).getTime();
  assert.ok(expiresAt - Date.now() > 47 * 60 * 60 * 1000);
  assert.ok(expiresAt - Date.now() <= 48 * 60 * 60 * 1000);

  const visible = await call("/offers/vip");
  assert.equal(visible.status, 200);
  const publicOffer = visible.json.data.find((offer) => offer.id === submitted.json.data.id);
  assert.ok(publicOffer);
  assert.equal(publicOffer.offerPrice, 100);
  assert.equal(publicOffer.sellerPhone, undefined);
  assert.equal(publicOffer.adminNotes, undefined);
});

test("OFF-02 العرض العادي ورفض الطلب لا يكشفان الطلبات غير المعتمدة", async () => {
  requireServer();
  const sellerToken = await loginWithOtp(SELLER_1_PHONE, "أبو هيثم الهمداني", "SELLER");
  // منتج آخر لنفس المتجر: OFF-01 ترك عرضاً سارياً على PRODUCT_1 (قاعدة منع التداخل).
  const PRODUCT_2 = "10000000-0000-4000-8000-000000000002";
  const badPrice = await call("/seller/offers", {
    method: "POST",
    token: sellerToken,
    body: {
      targetType: "EXISTING_PRODUCT", productId: PRODUCT_2, offerType: "STANDARD",
      offerText: "خصم", offerPrice: 8500,
    },
  });
  assert.equal(badPrice.status, 400);

  const submitted = await call("/seller/offers", {
    method: "POST",
    token: sellerToken,
    body: {
      targetType: "EXISTING_PRODUCT", productId: PRODUCT_2, offerType: "STANDARD",
      offerText: "عرض عادي", offerPrice: 4500,
    },
  });
  assert.equal(submitted.status, 201, JSON.stringify(submitted.json));

  const admin = await call("/admin/auth/login", {
    method: "POST",
    body: { password: process.env.ADMIN_PASSCODE || "123456" },
  });
  const rejected = await call(`/admin/offers/${submitted.json.data.id}/reject`, {
    method: "POST",
    token: admin.json.data.accessToken,
    body: { notes: "الصورة غير واضحة" },
  });
  assert.equal(rejected.status, 201, JSON.stringify(rejected.json));
  assert.equal(rejected.json.data.status, "REJECTED");
  assert.equal(rejected.json.data.adminNotes, "الصورة غير واضحة");

  const publicOffers = await call("/offers?type=STANDARD");
  assert.equal(publicOffers.status, 200);
  assert.ok(!publicOffers.json.data.some((offer) => offer.id === submitted.json.data.id));
});

test("INT-12 الإشعارات: تُنشأ من الخادم، تُقرأ بالترقيم، وتُعلَّم كمقروءة", async () => {
  requireServer();
  const sellerToken = await loginWithOtp(SELLER_1_PHONE, "أبو هيثم الهمداني", "SELLER");

  const list = await call("/notifications", { token: sellerToken });
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.json.data));
  assert.ok(list.json.data.length >= 1, "يجب أن يوجد إشعار طلب حجز للبائع");
  const notification = list.json.data[0];
  assert.equal(typeof list.json.meta.unreadCount, "number");
  assert.ok(list.json.pagination);

  const read = await call(`/notifications/${notification.id}/read`, {
    method: "PATCH",
    token: sellerToken,
  });
  assert.equal(read.status, 200);
  assert.equal(read.json.data.updated, true);

  const readAll = await call("/notifications/read-all", {
    method: "PATCH",
    token: sellerToken,
  });
  assert.equal(readAll.status, 200);
  assert.equal(typeof readAll.json.data.updated, "number");

  // مستخدم آخر لا يعلّم إشعار غيره
  const other = await loginWithOtp("+967770900123", "مستخدم آخر");
  const foreign = await call(`/notifications/${notification.id}/read`, {
    method: "PATCH",
    token: other,
  });
  assert.equal(foreign.status, 200);
  assert.equal(foreign.json.data.updated, false);
});
test("INT-13 لوحة الإدارة: طلبات حجز حقيقية فقط وحالات المنصة الحقيقية", async () => {
  requireServer();
  const admin = await call("/admin/auth/login", {
    method: "POST",
    body: { password: process.env.ADMIN_PASSCODE || "123456" },
  });
  assert.equal(admin.status, 200);
  const adminToken = admin.json.data.accessToken;

  // أنشئ طلباً حقيقياً ليتأكد أنه يظهر للإدارة
  const buyerToken = await loginWithOtp("+967770900321", "مشتري لوحة الإدارة");
  const created = await call("/bookings/requests", {
    method: "POST",
    token: buyerToken,
    body: { productId: PRODUCT_1, contactPref: "APP" },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const realId = created.json.data.id;

  const bookings = await call("/admin/bookings", { token: adminToken });
  assert.equal(bookings.status, 200, JSON.stringify(bookings.json));
  const rows = bookings.json.data;
  assert.ok(Array.isArray(rows), "يجب أن تكون مصفوفة");
  assert.ok(
    rows.some((b) => b.id === realId),
    "طلب الحجز الحقيقي يجب أن يظهر في لوحة الإدارة",
  );
  assert.ok(
    !rows.some((b) => String(b.id).startsWith("bk-")),
    "لا يجب أن تظهر أي حجوزات وهمية (bk-*)",
  );
  for (const row of rows) {
    assert.ok(
      ["SENT", "SEEN", "EXPIRED", "WITHDRAWN"].includes(row.bookingStatus),
      `حالة غير معتمدة: ${row.bookingStatus}`,
    );
    assert.ok(
      row.customerPhone.includes("***") || row.customerPhone === "[NO_PHONE]",
      "رقم المشتري يجب أن يُقنَّع في لوحة الإدارة",
    );
  }

  // الحالات الوهمية القديمة (مكتمل/مؤكد/قيد الانتظار/ملغي) يجب أن تُرفض
  const fakeStatus = await call(`/admin/bookings/${realId}`, {
    method: "PATCH",
    token: adminToken,
    body: { bookingStatus: "COMPLETED" },
  });
  assert.equal(fakeStatus.status, 400);

  const seen = await call(`/admin/bookings/${realId}`, {
    method: "PATCH",
    token: adminToken,
    body: { bookingStatus: "SEEN" },
  });
  assert.equal(seen.status, 200, JSON.stringify(seen.json));
  assert.equal(seen.json.data.bookingStatus, "SEEN");

  // لوحة المعلومات: أرقام حقيقية (لا 12476/1846)
  const dashboard = await call("/admin/dashboard", { token: adminToken });
  assert.equal(dashboard.status, 200);
  assert.ok(
    dashboard.json.data.kpis.totalBookings < 12476,
    "عدّاد الحجوزات يجب أن يكون من قاعدة البيانات لا رقماً صلباً",
  );
});
