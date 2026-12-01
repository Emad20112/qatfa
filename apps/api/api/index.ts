/**
 * نقطة الدخول لبيئة Vercel Serverless.
 *
 * Vercel ينشر ملفات `api/**` كدوال، ولا يسمح بعملية مستمعة دائمة. لذلك:
 *   1) ننشئ التطبيق مرة واحدة فقط في نطاق الوحدة (يُعاد استخدامه بين الاستدعاءات
 *      الدافئة) عبر `createQatfaApp` ثم `app.init()` بدون `listen`.
 *   2) نُصدّر دالة `(req, res)` تفوّض الطلب إلى محوّل Fastify.
 *
 * ملاحظة مهمة: يجب أن يبقى الاتصال بقاعدة البيانات عبر pooler (منفذ 6543)
 * لأن كل استدعاء serverless قد يفتح اتصالاً جديداً.
 */
import type { IncomingMessage, ServerResponse } from "http";
import {
  createQatfaApp,
  redactStartupError,
  qatfaBootstrapLogger,
} from "../src/app.factory";

type ServerlessHandler = (
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<void>;

let handlerPromise: Promise<ServerlessHandler> | null = null;

async function buildHandler(): Promise<ServerlessHandler> {
  // لا تُسجَّل ملفات الإدارة الثابتة هنا: تُخدم من مشروع Vercel الخاص بالواجهة.
  const { app } = await createQatfaApp({ registerStaticFiles: false });
  // init() يجهّز التطبيق ومستمعي الأحداث دون فتح منفذ.
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  const instance = app.getHttpAdapter().getInstance();

  return async (req, res) => {
    await instance.ready();
    instance.server.emit("request", req, res);
  };
}

/**
 * Vercel يستدعي هذه الدالة لكل طلب.
 * نفشل برسالة آمنة (بلا أسرار) بدل تعليق الاستدعاء حتى انتهاء المهلة، لأن
 * رسالة "انتهت مدة الاتصال" أرحم للمستخدم من خطأ غامض.
 */
export default async function vercelHandler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    if (!handlerPromise) {
      handlerPromise = buildHandler();
      // لا نُبقي وعداً فاشلاً في الذاكرة: تُعاد المحاولة في الاستدعاء التالي.
      handlerPromise.catch(() => {
        handlerPromise = null;
      });
    }
    const handler = await handlerPromise;
    await handler(req, res);
  } catch (error) {
    qatfaBootstrapLogger.error(
      `Serverless bootstrap failed: ${redactStartupError(error)}`,
    );
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    }
    res.end(
      JSON.stringify({
        success: false,
        statusCode: 503,
        message:
          "الخدمة غير متاحة مؤقتاً، تعذّر تهيئة الخادم. يرجى المحاولة بعد قليل.",
        data: null,
        meta: null,
        pagination: null,
        error: "SERVICE_UNAVAILABLE",
      }),
    );
  }
}
