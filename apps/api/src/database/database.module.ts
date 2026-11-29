/**
 * وحدة قاعدة البيانات — PostgreSQL حصرياً.
 *
 * - لا يوجد أي مسار In-Memory صامت. الوضع الوحيد المسموح به للذاكرة هو
 *   اختبارات معزولة تصرّح صراحةً بـ NODE_ENV=test + DB_ALLOW_IN_MEMORY=true،
 *   ويُرفض في أي بيئة أخرى.
 * - synchronize/dropSchema/migrationsRun ثابتة على false في data-source.options.
 * - التحقق من الإعدادات يتم داخل useFactory بعد تحميل ConfigModule، فيفشل
 *   التطبيق عند الإقلاع برسالة آمنة عند أي نقص أو قيمة غير صالحة.
 */
import { DynamicModule, Global, Logger, Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { InMemoryDatabaseModule } from "./in-memory-database.module";
import {
  DatabaseConfigurationError,
  describeDatabaseTarget,
  loadDatabaseConfig,
} from "./config/database.config";
import { buildTypeOrmOptions } from "./config/data-source.options";

/**
 * قرار الوضع يُتخذ من process.env وقت تحميل الوحدة (قبل تحميل .env).
 * لذلك لا نعتمد عليه إلا للتصريح الصريح بالذاكرة؛ الافتراضي دائماً PostgreSQL.
 */
function isExplicitInMemoryMode(): boolean {
  return (
    String(process.env.DB_ALLOW_IN_MEMORY ?? "").toLowerCase() === "true" &&
    String(process.env.NODE_ENV ?? "").toLowerCase() === "test"
  );
}

const DATABASE_ENV_KEYS = [
  "NODE_ENV",
  "DATABASE_URL",
  "DB_HOST",
  "DB_PORT",
  "DB_USER",
  "DB_PASSWORD",
  "DB_NAME",
  "DB_SCHEMA",
  "DB_SSL",
  "DB_SSL_REJECT_UNAUTHORIZED",
  "DB_POOL_SIZE",
  "DB_CONNECT_TIMEOUT_MS",
  "DB_LOGGING",
  "DB_SYNC",
  "DB_DROP_SCHEMA",
  "DB_ALLOW_IN_MEMORY",
  "DB_STARTUP_REQUIRE_MIGRATIONS",
  "DB_STARTUP_MAX_RETRIES",
  "DB_STARTUP_RETRY_DELAY_MS",
] as const;

function buildEnvSnapshot(configService: ConfigService): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {};
  for (const key of DATABASE_ENV_KEYS) {
    const value = configService.get<string>(key);
    env[key] = value === undefined || value === null ? process.env[key] : String(value);
  }
  return env;
}

@Global()
@Module({})
export class DatabaseModule {
  private static readonly logger = new Logger(DatabaseModule.name);

  static forRoot(): DynamicModule {
    if (isExplicitInMemoryMode()) {
      this.logger.warn(
        "In-memory repositories are active (NODE_ENV=test + DB_ALLOW_IN_MEMORY=true). Never use in production.",
      );
      return InMemoryDatabaseModule.forRoot();
    }

    return {
      module: DatabaseModule,
      imports: [
        TypeOrmModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (configService: ConfigService) => {
            const config = loadDatabaseConfig(buildEnvSnapshot(configService));
            if (config.mode !== "postgres") {
              throw new DatabaseConfigurationError(
                "PostgreSQL is required; in-memory fallback is disabled. Application startup aborted.",
              );
            }
            this.logger.log(
              `Connecting to PostgreSQL at ${describeDatabaseTarget(config)}`,
            );
            return buildTypeOrmOptions(config);
          },
        }),
      ],
      exports: [TypeOrmModule],
    };
  }

  static forFeature(entities: Function[]): DynamicModule {
    if (isExplicitInMemoryMode()) {
      return InMemoryDatabaseModule.forFeature(entities);
    }
    return TypeOrmModule.forFeature(entities);
  }
}
