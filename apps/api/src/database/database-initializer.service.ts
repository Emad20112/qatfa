/**
 * DatabaseInitializerService — حارس الإقلاع.
 *
 * المسؤوليات:
 *  1. التحقق من نجاح الاتصال بـ PostgreSQL قبل قبول أي طلب.
 *  2. التحقق من أن قاعدة البيانات المقصودة هي فعلاً PostgreSQL (لا بديل).
 *  3. التحقق من حالة Migrations: أي Migration معلّقة = Schema متأخرة.
 *  4. عدم تنفيذ أي Migration هنا إطلاقاً (تُنفَّذ في Job مستقل).
 *
 * السياسة:
 *  - فشل الاتصال: إعادة محاولة محدودة (DB_STARTUP_MAX_RETRIES) ثم إيقاف التطبيق.
 *  - Migrations معلّقة: يُسجَّل تحذير دائماً، ويُوقف الإقلاع إذا
 *    DB_STARTUP_REQUIRE_MIGRATIONS=true (وهو الافتراضي في الإنتاج).
 *  - أي رسالة خطأ لا تحتوي كلمة مرور أو Connection String.
 */
import { Injectable, Logger, OnApplicationBootstrap, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DataSource } from "typeorm";
import {
  DatabaseConfigurationError,
  describeDatabaseTarget,
  loadDatabaseConfig,
} from "./config/database.config";


export interface DatabaseStartupStatus {
  connected: boolean;
  pendingMigrations: string[];
  appliedMigrations: string[];
  target: string;
  checkedAt: Date;
}

@Injectable()
export class DatabaseInitializerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DatabaseInitializerService.name);
  private status: DatabaseStartupStatus | null = null;

  constructor(
    @Optional() private readonly dataSource: DataSource | null,
    private readonly configService: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // في وضع الاختبارات المعزولة (in-memory) لا يوجد DataSource حقيقي للتحقق منه.
    if (this.isInMemoryMode()) return;
    await this.initialize();
  }

  /**
   * الوضع الوحيد المسموح به بلا PostgreSQL: NODE_ENV=test + DB_ALLOW_IN_MEMORY=true.
   * يطابق قرار DatabaseModule نفسه، ولا يُفعَّل أبداً في الإنتاج.
   */
  private isInMemoryMode(): boolean {
    return (
      String(this.configService.get<string>("DB_ALLOW_IN_MEMORY") ?? process.env.DB_ALLOW_IN_MEMORY ?? "").toLowerCase() === "true" &&
      String(this.configService.get<string>("NODE_ENV") ?? process.env.NODE_ENV ?? "").toLowerCase() === "test"
    );
  }

  async initialize(): Promise<DatabaseStartupStatus> {
    if (!this.dataSource) {
      throw new DatabaseConfigurationError(
        "PostgreSQL DataSource is not available. Application startup aborted.",
      );
    }
    const config = loadDatabaseConfig(this.envSnapshot());
    if (config.mode !== "postgres") {
      throw new DatabaseConfigurationError(
        "PostgreSQL is required at startup; in-memory fallback is disabled. Application startup aborted.",
      );
    }

    const target = describeDatabaseTarget(config);
    const attempts = Math.max(1, config.startupMaxRetries + 1);

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        if (!this.dataSource.isInitialized) {
          await this.dataSource.initialize();
        }
        await this.dataSource.query("SELECT 1");
        const pendingNames = await this.listPending();
        const executed = await this.dataSource
          .query<
            { name: string }[]
          >('SELECT name FROM "migrations" ORDER BY id ASC')
          .catch(() => []);

        this.status = {
          connected: true,
          pendingMigrations: pendingNames,
          appliedMigrations: executed.map((row) => row.name),
          target,
          checkedAt: new Date(),
        };

        if (this.status.pendingMigrations.length > 0) {
          const message =
            `Database schema is behind: ${this.status.pendingMigrations.length} pending migration(s) on ${target}. ` +
            `Run the database migration job before starting application replicas.`;
          if (config.requireMigrations) {
            throw new DatabaseConfigurationError(
              `${message} Application startup aborted.`,
            );
          }
          this.logger.warn(message);
        }

        this.logger.log(
          `Database connection verified at ${target}; ${this.status.appliedMigrations.length} migration(s) applied.`,
        );
        return this.status;
      } catch (error) {
        const reason = this.safeReason(error);
        if (attempt >= attempts) {
          this.logger.error(
            `Database connection failed after ${attempts} attempt(s) at ${target}: ${reason}`,
          );
          throw new DatabaseConfigurationError(
            `Database connection could not be established. Application startup aborted.`,
          );
        }
        this.logger.warn(
          `Database connection attempt ${attempt}/${attempts} failed at ${target}: ${reason}. Retrying in ${config.startupRetryDelayMs}ms.`,
        );
        await new Promise((resolve) =>
          setTimeout(resolve, config.startupRetryDelayMs),
        );
      }
    }

    // لا يُتوقع الوصول إلى هنا، لكنه مخرج آمن.
    throw new DatabaseConfigurationError(
      "Database connection could not be established. Application startup aborted.",
    );
  }

  getStatus(): DatabaseStartupStatus | null {
    return this.status;
  }

  private async listPending(): Promise<string[]> {
    // TypeORM 0.3: showMigrations() يعيد boolean فقط، لذلك نقارن الـ Migrations
    // المحمّلة فعلياً في الـ DataSource مع السجلات المنفّذة في جدول migrations.
    const loaded = (this.dataSource.migrations ?? []).map((migration) =>
      migration.constructor?.name ?? "",
    ).filter(Boolean);
    if (loaded.length === 0) return [];

    const queryRunner = this.dataSource.createQueryRunner();
    try {
      const hasTable = await queryRunner.hasTable("migrations");
      if (!hasTable) return loaded;
      const rows = await queryRunner.query(
        'SELECT name FROM "migrations"',
      ) as Array<{ name: string }>;
      const applied = new Set(rows.map((row) => row.name));
      return loaded.filter((name) => !applied.has(name));
    } finally {
      await queryRunner.release();
    }
  }

  private envSnapshot(): Record<string, string | undefined> {
    const env: Record<string, string | undefined> = {};
    const keys = [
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
    ];
    for (const key of keys) {
      const value = this.configService.get<string>(key);
      env[key] =
        value === undefined || value === null
          ? process.env[key]
          : String(value);
    }
    return env;
  }

  /** يستخرج سبباً آمناً بلا كلمة مرور أو سلسلة اتصال. */
  private safeReason(error: unknown): string {
    const raw = error instanceof Error ? error.message : String(error);
    return raw
      .replace(/postgres(ql)?:\/\/[^\s"']+/gi, "postgres://[REDACTED]")
      .replace(/password=[^\s&"']+/gi, "password=[REDACTED]")
      .slice(0, 300);
  }
}
