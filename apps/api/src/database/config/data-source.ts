/**
 * DataSource مستقل لأوامر TypeORM CLI (generate / create / run / revert / show)
 * ولـ Migration Job المستقل.
 *
 * تُقرأ الإعدادات من نفس طبقة database.config المستخدمة في التطبيق
 * حتى لا يتكرر منطق الاتصال أو يختلف بينهما.
 *
 * حساب المهاجرات (اختياري، مبدأ أقل صلاحية):
 *   DB_MIGRATION_URL، أو DB_MIGRATION_USER + DB_MIGRATION_PASSWORD
 * إن لم يُضبطا، تُستخدم إعدادات التطبيق نفسها.
 */
import { DataSource } from "typeorm";
import { AllEntities } from "../index";
import {
  type DatabaseConfig,
  type EnvLike,
  DatabaseConfigurationError,
  loadDatabaseConfig,
  loadEnvFiles,
} from "./database.config";
import { resolveMigrationFiles } from "./resolve-migrations";

function withMigrationCredentials(
  config: DatabaseConfig,
  env: EnvLike,
): DatabaseConfig {
  const migrationUrl = (env.DB_MIGRATION_URL ?? "").trim();
  if (migrationUrl) {
    if (!/^postgres(ql)?:\/\//i.test(migrationUrl)) {
      throw new DatabaseConfigurationError(
        "DB_MIGRATION_URL must start with postgres:// or postgresql://. Aborted.",
      );
    }
    return { ...config, url: migrationUrl };
  }
  const migrationUser = (env.DB_MIGRATION_USER ?? "").trim();
  const migrationPassword = env.DB_MIGRATION_PASSWORD;
  if (migrationUser && migrationPassword !== undefined) {
    return { ...config, username: migrationUser, password: migrationPassword };
  }
  return config;
}

export function createCliDataSource(env: EnvLike = process.env): DataSource {
  loadEnvFiles(env);
  const config = withMigrationCredentials(loadDatabaseConfig(env), env);

  if (config.mode === "in-memory") {
    throw new DatabaseConfigurationError(
      "Migrations require a real PostgreSQL connection; in-memory is not supported. Aborted.",
    );
  }

  const connectionOptions = config.url
    ? { url: config.url }
    : {
        host: config.host,
        port: config.port,
        username: config.username,
        password: config.password,
        database: config.database,
      };

  return new DataSource({
    type: "postgres",
    ...connectionOptions,
    entities: AllEntities,
    migrations: resolveMigrationFiles(),
    migrationsTableName: "migrations",
    // ثوابت أمنية غير قابلة للتفعيل من البيئة
    synchronize: false,
    dropSchema: false,
    migrationsRun: false,
    ssl: config.ssl || undefined,
    schema: config.schema,
    logging: config.logging ? ["error", "warn"] : false,
    extra: {
      max: Math.min(config.poolSize, 5),
      connectionTimeoutMillis: config.connectTimeoutMs,
    },
  });
}
