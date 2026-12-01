/**
 * نقطة تشغيل NestJS القياسية للخادم المحلي وإطار Vercel NestJS.
 * تشارك إعدادات التطبيق مع المعالج serverless عبر app.factory.ts.
 */
import { NestFactory } from "@nestjs/core";
import {
  createQatfaApp,
  qatfaBootstrapLogger,
  redactStartupError,
} from "./app.factory";

async function bootstrap() {
  const { app, port, host } = await createQatfaApp({
    nestFactory: NestFactory,
  });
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
