/**
 * نقطة تشغيل الخادم الدائم (محلي / Docker / أي منصة تشغّل عملية Node).
 *
 * على Vercel لا تُستخدم هذه النقطة إطلاقًا — تُستخدم `api/index.ts` لأن Vercel
 * لا يسمح بعملية مستمعة دائمة.
 *
 * كل إعدادات التطبيق تعيش في `app.factory.ts` حتى لا تتفرّع نسختان.
 */
import {
  createQatfaApp,
  qatfaBootstrapLogger,
  redactStartupError,
} from "./app.factory";

async function bootstrap() {
  const { app, port, host } = await createQatfaApp();
  await app.listen(port, host);
  qatfaBootstrapLogger.log(
    `🌿 منصة قطفة - لوحة التحكم والخادم يعملان على: http://${host}:${port}/`,
  );
  qatfaBootstrapLogger.log(
    `📑 توثيق الـ Swagger متاح على: http://${host}:${port}/docs`,
  );
}

bootstrap().catch((error) => {
  // فشل الإقلاع (إعدادات ناقصة أو قاعدة بيانات غير متاحة): رسالة آمنة بلا أسرار.
  qatfaBootstrapLogger.error(
    `Application startup aborted. Reason: ${redactStartupError(error)}`,
  );
  process.exit(1);
});
