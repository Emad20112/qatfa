/**
 * Migration Job — عملية مستقلة تُنفَّذ مرة واحدة ضمن النشر، وليس من نسخ Backend.
 *
 * الاستخدام:
 *   node apps/api/dist/database/migration-runner.js            # تنفيذ الـ Migrations المعلّقة
 *   node apps/api/dist/database/migration-runner.js --show     # عرض الحالة دون تنفيذ
 *   node apps/api/dist/database/migration-runner.js --revert   # التراجع عن آخر Migration
 *
 * ضمانات:
 *  - PostgreSQL Advisory Lock يمنع تنفيذ مهاجرات متزامن من أكثر من Job/Replica.
 *  - الخروج بـ 0 عند النجاح، وبغير 0 عند الفشل (لتوقف خط النشر).
 *  - لا تنفّذ أوامر مرتّبة من بيانات غير موثوقة، ولا تطبع أسرار الاتصال.
 */
import { DataSource } from "typeorm";
import {
  loadDatabaseConfig,
  describeDatabaseTarget,
  loadEnvFiles,
} from "./config/database.config";
import { createCliDataSource } from "./config/data-source";

/** معرّف ثابت لقفل المهاجرات (أي رقم ثابت داخل نطاق bigint). */
const MIGRATION_LOCK_ID = 967_202_611;

export interface MigrationJobResult {
  executed: string[];
  pendingBefore: number;
  pendingAfter: number;
}

/** يحسب أسماء الـ Migrations المعلّقة (محمّلة لكن غير مسجّلة في جدول migrations). */
export async function listPendingMigrations(
  dataSource: DataSource,
): Promise<string[]> {
  const runner = dataSource.createQueryRunner();
  try {
    // مصدر الحقيقة هو ما حمّله TypeORM فعلاً — وقد يعيد نسخاً "ghost" للمهاجرات
    // المعلّقة داخل MigrationExecutor. استخدام dataSource.migrations قد يعدّ
    // مهاجرة منفَّذة كمعلّقة (أو العكس عند schema مخصص).
    const loaded: string[] =
      typeof (dataSource as any).migrations !== "undefined" &&
      Array.isArray((dataSource as any).migrations)
        ? (dataSource as any).migrations
            .map((migration: any) => migration?.name ?? migration?.constructor?.name ?? "")
            .filter(Boolean)
        : [];
    if (loaded.length === 0) return [];

    const tableName = dataSource.options.migrationsTableName || "migrations";
    const schema =
      (dataSource.options as { schema?: string }).schema ||
      (dataSource.driver.options as { schema?: string }).schema;
    const qualified = schema
      ? `"${schema}"."${tableName}"`
      : `"${tableName}"`;

    // لا نعتمد على runner.hasTable("migrations"): عند استخدام schema مخصص
    // يبحث TypeORM في public فلا يجد الجدول ويُبلّغ أن كل المهاجرات معلّقة.
    // التحقق عبر information_schema صريح ومحدد بالـ schema.
    const exists: Array<{ exists: boolean }> = await runner.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
          WHERE table_name = $1 AND table_schema = COALESCE($2, current_schema())
       ) AS exists`,
      [tableName, schema ?? null],
    );
    if (!exists[0]?.exists) return loaded;

    const rows: Array<{ name: string }> = await runner.query(
      `SELECT "name" FROM ${qualified}`,
    );
    const applied = new Set(rows.map((row) => row.name));
    return loaded.filter((name) => !applied.has(name));
  } finally {
    await runner.release();
  }
}

/**
 * ينفّذ الـ Migrations تحت قفل Advisory.
 * القفل مأخوذ على مستوى الجلسة، ويُحرَّر بنهاية الاتصال أو عبر pg_advisory_unlock.
 */
export async function runMigrationsWithLock(
  dataSource: DataSource,
  options: { revert?: boolean } = {},
): Promise<MigrationJobResult> {
  if (!dataSource.isInitialized) {
    await dataSource.initialize();
  }

  let acquired = false;
  try {
    const lockRows: Array<{ locked: boolean }> = await dataSource.query(
      "SELECT pg_try_advisory_lock($1) AS locked",
      [MIGRATION_LOCK_ID],
    );
    acquired = Boolean(lockRows?.[0]?.locked);
    if (!acquired) {
      throw new Error(
        "Another migration job is running (advisory lock is held). Aborting to avoid concurrent schema changes.",
      );
    }

    const pendingBefore = await listPendingMigrations(dataSource);

    if (options.revert) {
      await dataSource.undoLastMigration({ transaction: "all" });
    } else {
      const executed = await dataSource.runMigrations({ transaction: "all" });
      void executed;
    }

    const pendingAfter = await listPendingMigrations(dataSource);
    return {
      executed: pendingBefore,
      pendingBefore: pendingBefore.length,
      pendingAfter: pendingAfter.length,
    };
  } finally {
    if (acquired) {
      try {
        await dataSource.query("SELECT pg_advisory_unlock($1)", [
          MIGRATION_LOCK_ID,
        ]);
      } catch {
        /* يتم تحريره تلقائياً عند إغلاق الاتصال */
      }
    }
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const revert = args.includes("--revert");
  const showOnly = args.includes("--show");

  // تحميل .env قبل قراءة الإعدادات (أوامر CLI تعمل خارج Nest/ConfigModule).
  loadEnvFiles(process.env, [".env", "apps/api/.env"]);
  const config = loadDatabaseConfig(process.env);
  if (config.mode !== "postgres") {
    console.error(
      "Migration job requires a PostgreSQL configuration. Aborted.",
    );
    process.exit(1);
  }
  console.log(`[migration-job] target: ${describeDatabaseTarget(config)}`);

  const dataSource = createCliDataSource(process.env);
  try {
    if (showOnly) {
      await dataSource.initialize();
      const pending = await listPendingMigrations(dataSource);
      console.log(
        pending.length === 0
          ? "[migration-job] schema is up to date."
          : `[migration-job] pending migrations (${pending.length}): ${pending.join(", ")}`,
      );
      return;
    }

    const result = await runMigrationsWithLock(dataSource, { revert });
    if (revert) {
      console.log("[migration-job] last migration reverted successfully.");
    } else if (result.pendingBefore === 0) {
      console.log("[migration-job] no pending migrations; nothing to do.");
    } else {
      console.log(
        `[migration-job] applied ${result.pendingBefore} migration(s); pending after: ${result.pendingAfter}.`,
      );
    }
    if (result.pendingAfter > 0) {
      throw new Error("Migrations are still pending after the run.");
    }
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

if (require.main === module) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      `[migration-job] failed: ${message
        .replace(/postgres(ql)?:\/\/[^\s"']+/gi, "postgres://[REDACTED]")
        .replace(/password=[^\s&"']+/gi, "password=[REDACTED]")}`,
    );
    process.exit(1);
  });
}
