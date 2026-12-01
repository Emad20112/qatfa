import type { TypeOrmModuleOptions } from "@nestjs/typeorm";
import { SAFE_SQL_LOG_LEVELS } from "./logging";
import { AllEntities } from "../index";
import type { DatabaseConfig } from "./database.config";
import { isServerlessRuntime } from "./database.config";
import { resolveMigrationFiles } from "./resolve-migrations";

/**
 * يبني إعدادات TypeORM من إعداد قاعدة البيانات المعتمد.
 *
 * القيم التالية ثابتة ولا تُقرأ من أي متغير بيئة:
 *   synchronize: false  ← ممنوع تعديل الـ Schema تلقائياً
 *   dropSchema:    false ← ممنوع إسقاط الـ Schema
 *   migrationsRun: false ← Migrations تُنفَّذ عبر Job مستقل فقط
 */
export function buildTypeOrmOptions(
  config: DatabaseConfig,
): TypeOrmModuleOptions {
  if (config.mode !== "postgres") {
    throw new Error(
      "buildTypeOrmOptions requires a PostgreSQL configuration; in-memory is not supported.",
    );
  }

  const common: TypeOrmModuleOptions = {
    type: "postgres" as const,
    entities: AllEntities,
    synchronize: false as const,
    dropSchema: false as const,
    migrationsRun: false as const,
    migrationsTableName: "migrations",
    // تُستخدم للتحقق من حالة الـ Migrations فقط (لا تُنفَّذ تلقائياً).
    migrations: resolveMigrationFiles(),
    logging: config.logging ? [...SAFE_SQL_LOG_LEVELS] : false,
    // إعادة المحاولة يتحكم بها Start/Retry:
    // 1. عدم تكرار محاولة الاتصال داخل TypeOrmModule كي لا ينشئ
    //    مضاعفاً (TypeOrm retries × DatabaseInitializer retries).
    // 2. retryDelay موحّد مع سياستنا.
    retryAttempts: 1,
    retryDelay: config.startupRetryDelayMs,
    extra: {
      max: config.poolSize,
      connectionTimeoutMillis: config.connectTimeoutMs,
      // في serverless: لا نُبقي اتصالات خاملة تستنفد حدّ الـ pooler.
      ...(isServerlessRuntime(process.env as Record<string, string | undefined>)
        ? { idleTimeoutMillis: 5000, maxUses: 7500 }
        : {}),
    },
  };

  if (config.url) {
    return {
      ...common,
      url: config.url,
      ssl: config.ssl || undefined,
      schema: config.schema,
    };
  }

  return {
    ...common,
    host: config.host,
    port: config.port,
    username: config.username,
    password: config.password,
    database: config.database,
    ssl: config.ssl || undefined,
    schema: config.schema,
  };
}
