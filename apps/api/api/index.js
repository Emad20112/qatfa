/**
 * نقطة الدخول لبيئة Vercel Serverless — JavaScript عادي، بلا Decorators.
 *
 * السبب: Vercel تترجم ملفات `api/**` بـ esbuild ولا تستدعي `tsc`، وبالتالي لا
 * تُولَّد `design:paramtypes`. Nest DI يعتمد كلياً على هذه البيانات، فظهر في
 * الإنتاج:
 *   "Nest can't resolve dependencies of the JwtStrategy (?, UserRepository)"
 * ثم لاحقاً `No exports found in module ".../apps/api/src/main.js"` (ترجمة
 * النموذج السابق الذي كان يتصدّر بـ bootstrap() بلا default export).
 *
 * الحل: هذه الوحدة تستورد فقط مخرجات `tsc` المترجمة مسبقاً في `dist/`،
 * وتُنتَج عبر `npm run build:vercel` في buildCommand داخل apps/vercel.json.
 * ويفرض ذلك آلياً: node scripts/check-serverless-entry.mjs
 */
"use strict";

let core = null;
let loadError = null;
try {
  core = require("../dist/app.factory.js");
} catch (error) {
  loadError = error instanceof Error ? error.message : String(error);
}

const createQatfaApp = core && core.createQatfaApp;
const redactStartupError =
  (core && core.redactStartupError) || ((err) => String(err && err.message));
const qatfaBootstrapLogger =
  (core && core.qatfaBootstrapLogger) || { error: (msg) => console.error(msg) };

/** آخر سبب إقلاع فاشل (مقنّع) — يُعرض في /health. */
let lastBootstrapError = loadError ? `build-missing: ${loadError}` : null;
let handlerPromise = null;

function sendJson(res, statusCode, payload) {
  if (res.headersSent) return;
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

async function buildHandler() {
  if (!createQatfaApp) {
    throw new Error(
      "مخرجات البناء dist/app.factory.js غير متوفرة. شغّل build:vercel أثناء النشر.",
    );
  }
  // لا تُسجَّل ملفات الإدارة الثابتة هنا: تُخدم من مشروع Vercel للواجهة.
  const { app } = await createQatfaApp({ registerStaticFiles: false });
  await app.init();
  const instance = app.getHttpAdapter().getInstance();
  await instance.ready();

  return async (req, res) => {
    await instance.ready();
    instance.server.emit("request", req, res);
  };
}

/** Vercel يستدعي هذه الدالة لكل طلب. */
module.exports = async function vercelHandler(req, res) {
  try {
    const requestPath = String(req.url || "").split("?")[0];

    // مسار تشخيصي لا يحتاج إقلاع Nest ويُظهر سبب أي فشل إقلاع.
    if (requestPath === "/health" || requestPath.endsWith("/health")) {
      sendJson(res, lastBootstrapError ? 503 : 200, {
        success: !lastBootstrapError,
        status: lastBootstrapError ? "bootstrap_failed" : "ok",
        service: "qatfa-api",
        region: process.env.VERCEL_REGION || null,
        commit: (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7) || null,
        reason: lastBootstrapError,
      });
      return;
    }

    // أصول ثابتة لا تُخدم من الـ API. بدون هذا تُحوّل Vercel ردة فعل Nest
    // الفاشلة إلى FUNCTION_INVOCATION_FAILED (خطأ 500 في console المتصفح
    // لملف favicon.ico) بدل 404 عادية.
    if (
      /^\/(favicon\.ico|favicon\.(png|svg)|robots\.txt|sitemap\.xml)$/i.test(
        requestPath,
      ) ||
      requestPath.indexOf("/assets/") === 0
    ) {
      sendJson(res, 404, {
        success: false,
        statusCode: 404,
        message: "Static assets are served by the admin project, not the API.",
        error: "NOT_FOUND",
      });
      return;
    }

    if (!handlerPromise) {
      handlerPromise = buildHandler();
      handlerPromise.catch(() => {
        handlerPromise = null;
      });
    }
    const handler = await handlerPromise;
    await handler(req, res);
  } catch (error) {
    lastBootstrapError = redactStartupError(error);
    qatfaBootstrapLogger.error(
      "Serverless bootstrap failed: " + lastBootstrapError,
    );
    sendJson(res, 503, {
      success: false,
      statusCode: 503,
      message:
        "الخدمة غير متاحة مؤقتاً، تعذّر تهيئة الخادم. يرجى المحاولة بعد قليل.",
      data: null,
      meta: null,
      pagination: null,
      error: "SERVICE_UNAVAILABLE",
    });
  }
};
