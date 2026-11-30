/**
 * Seed runner — بذر البيانات المرجعية (محافظات/مديريات/أسواق/إصدار التطبيق).
 *
 * لا يُنفّذ تلقائياً عند الإقلاع، ويُشغَّل يدوياً بعد نجاح الـ Migrations:
 *   pnpm --filter @qatfa/api db:seed
 *
 * يستخدم نفس اتصال الـ CLI (وبالتالي نفس فحص الإعدادات)، ويكون idempotent:
 * لا يضيف شيئاً إذا كانت البيانات موجودة.
 */
import { createCliDataSource } from "../config/data-source";
import { runDatabaseSeed } from "./initial.seed";

async function main(): Promise<void> {
  const dataSource = createCliDataSource(process.env);
  try {
    await dataSource.initialize();
    await runDatabaseSeed(dataSource);
    console.log("[seed] reference data is up to date.");
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    `[seed] failed: ${message
      .replace(/postgres(ql)?:\/\/[^\s"']+/gi, "postgres://[REDACTED]")
      .replace(/password=[^\s&"']+/gi, "password=[REDACTED]")}`,
  );
  process.exit(1);
});
