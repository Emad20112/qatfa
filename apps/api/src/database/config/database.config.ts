/**
 * إعدادات قاعدة البيانات — مصدر واحد للحقيقة (Single Source of Truth)
 *
 * تُستخدم هذه الوحدة من:
 *  - وحدة NestJS (DatabaseModule) عبر ConfigService.
 *  - TypeORM CLI / Migration Job عبر متغيرات العملية.
 *
 * قواعد صارمة:
 *  1. PostgreSQL هو المحرك الوحيد في كل البيئات.
 *  2. synchronize/dropSchema ممنوعان نهائياً ولا يمكن تفعيلهما بمتغير بيئة.
 *  3. In-Memory مسموح فقط في NODE_ENV=test مع تصريح صريح DB_ALLOW_IN_MEMORY=true.
 *  4. لا تُطبع كلمات المرور أو سلاسل الاتصال في أي رسالة خطأ أو سجل.
 */

export type DatabaseMode = "postgres" | "in-memory";

export interface DatabaseConfig {
  mode: DatabaseMode;
  isProduction: boolean;
  /** سلسلة اتصال كاملة (بديل عن DB_*) — تُستخدم إن وُجدت */
  url?: string;
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  schema: string;
  ssl: false | { rejectUnauthorized: boolean };
  poolSize: number;
  connectTimeoutMs: number;
  logging: boolean;
  /** هل يجب أن تكون كل الـ Migrations منفذة قبل قبول الإقلاع؟ */
  requireMigrations: boolean;
  startupMaxRetries: number;
  startupRetryDelayMs: number;
}

export class DatabaseConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseConfigurationError";
  }
}

export type EnvLike = Record<string, string | undefined>;

const ALLOWED_NODE_ENVS = new Set(["production", "development", "test"]);

function readString(env: EnvLike, key: string): string {
  const value = env[key];
  return typeof value === "string" ? value.trim() : "";
}

function requireNonEmpty(env: EnvLike, key: string): string {
  const value = readString(env, key);
  if (!value) {
    throw new DatabaseConfigurationError(
      `Database configuration is incomplete: ${key} is required. Application startup aborted.`,
    );
  }
  return value;
}

function parseInteger(
  env: EnvLike,
  key: string,
  options: { fallback?: number; min: number; max: number },
): number {
  const raw = readString(env, key);
  if (!raw) {
    if (options.fallback !== undefined) return options.fallback;
    throw new DatabaseConfigurationError(
      `Database configuration is incomplete: ${key} is required. Application startup aborted.`,
    );
  }
  if (!/^\d+$/.test(raw)) {
    throw new DatabaseConfigurationError(
      `Database configuration is invalid: ${key} must be an integer. Application startup aborted.`,
    );
  }
  const parsed = Number(raw);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < options.min ||
    parsed > options.max
  ) {
    throw new DatabaseConfigurationError(
      `Database configuration is invalid: ${key} must be between ${options.min} and ${options.max}. Application startup aborted.`,
    );
  }
  return parsed;
}

function parseBoolean(env: EnvLike, key: string, fallback: boolean): boolean {
  const raw = readString(env, key).toLowerCase();
  if (!raw) return fallback;
  if (["true", "1", "yes", "on"].includes(raw)) return true;
  if (["false", "0", "no", "off"].includes(raw)) return false;
  throw new DatabaseConfigurationError(
    `Database configuration is invalid: ${key} must be true or false. Application startup aborted.`,
  );
}

/**
 * يرفض أي محاولة لإعادة تفعيل المزامنة التلقائية أو إسقاط الـ Schema
 * عبر متغيرات بيئة — لا يوجد أي مسار شرعي لتفعيلها.
 */
export function assertNoSchemaAutoSync(env: EnvLike): void {
  const syncFlags = [
    "DB_SYNC",
    "TYPEORM_SYNC",
    "TYPEORM_SYNCHRONIZE",
    "DB_SYNCHRONIZE",
  ];
  for (const key of syncFlags) {
    const value = readString(env, key).toLowerCase();
    if (["true", "1", "yes", "on"].includes(value)) {
      throw new DatabaseConfigurationError(
        `${key} is not supported: automatic schema synchronization is permanently disabled. ` +
          `Use TypeORM migrations instead. Application startup aborted.`,
      );
    }
  }

  const dropFlags = ["DB_DROP_SCHEMA", "TYPEORM_DROP_SCHEMA"];
  for (const key of dropFlags) {
    const value = readString(env, key).toLowerCase();
    if (["true", "1", "yes", "on"].includes(value)) {
      throw new DatabaseConfigurationError(
        `${key} is not supported: dropping the schema is permanently disabled. Application startup aborted.`,
      );
    }
  }
}

function isPlaceholder(value: string): boolean {
  return (
    value.includes("[YOUR") ||
    value.includes("your-project") ||
    value.includes("change_me")
  );
}

/**
 * يحمّل الإعدادات ويتحقق منها. يرمي DatabaseConfigurationError برسائل آمنة
 * (بدون كلمة مرور أو سلسلة اتصال) عند أي نقص أو قيمة غير صالحة.
 */
export function loadDatabaseConfig(env: EnvLike = process.env): DatabaseConfig {
  assertNoSchemaAutoSync(env);

  const rawNodeEnv = readString(env, "NODE_ENV").toLowerCase();
  if (rawNodeEnv && !ALLOWED_NODE_ENVS.has(rawNodeEnv)) {
    throw new DatabaseConfigurationError(
      `NODE_ENV is invalid: expected production, development or test. Application startup aborted.`,
    );
  }
  const nodeEnv = rawNodeEnv || "development";
  const isProduction = nodeEnv === "production";

  const allowInMemory = parseBoolean(env, "DB_ALLOW_IN_MEMORY", false);
  if (allowInMemory) {
    if (nodeEnv !== "test") {
      throw new DatabaseConfigurationError(
        `DB_ALLOW_IN_MEMORY is only permitted when NODE_ENV=test. Application startup aborted.`,
      );
    }
    return buildInMemoryConfig(isProduction, env);
  }

  const url = readString(env, "DATABASE_URL");
  const hasUrl = Boolean(url) && !isPlaceholder(url);
  if (url && !hasUrl) {
    // رابط بديل/قالب: نتجاهله ونكمل بالمتغيرات المنفصلة أو نفشل بوضوح أدناه.
    // لا نطبع الرابط نفسه لأنه قد يحتوي بيانات اعتماد.
    throw new DatabaseConfigurationError(
      `DATABASE_URL contains placeholder values. Set a real PostgreSQL connection string. Application startup aborted.`,
    );
  }

  if (hasUrl) {
    if (!/^postgres(ql)?:\/\//i.test(url)) {
      throw new DatabaseConfigurationError(
        `DATABASE_URL must start with postgres:// or postgresql://. Application startup aborted.`,
      );
    }
    return buildPostgresConfig(env, { isProduction, url });
  }

  const host = requireNonEmpty(env, "DB_HOST");
  const port = parseInteger(env, "DB_PORT", { min: 1, max: 65535 });
  const username = requireNonEmpty(env, "DB_USER");
  const password = requireNonEmpty(env, "DB_PASSWORD");
  const database = requireNonEmpty(env, "DB_NAME");

  if (isPlaceholder(password)) {
    throw new DatabaseConfigurationError(
      `DB_PASSWORD contains placeholder values. Set a real database password. Application startup aborted.`,
    );
  }

  return buildPostgresConfig(env, {
    isProduction,
    host,
    port,
    username,
    password,
    database,
  });
}

interface PostgresSeed {
  isProduction: boolean;
  url?: string;
  host?: string;
  port?: number;
  username?: string;
  password?: string;
  database?: string;
}

function isSupabasePoolerTarget(seed: PostgresSeed): boolean {
  let host = seed.host ?? "";
  if (seed.url) {
    try {
      host = new URL(seed.url).hostname;
    } catch {
      return false;
    }
  }

  return /^[a-z0-9-]+\.pooler\.supabase\.com\.?$/i.test(host.trim());
}

/**
 * هل نعمل داخل بيئة serverless قصيرة العمر؟
 * Vercel يضبط VERCEL=1 تلقائياً؛ لا نعتمد على NODE_ENV وحده لأن التشغيل
 * المحلي قد يكون production أيضاً.
 */
export function isServerlessRuntime(env: EnvLike): boolean {
  return (
    readString(env, "VERCEL") === "1" ||
    Boolean(readString(env, "VERCEL_ENV")) ||
    Boolean(readString(env, "AWS_LAMBDA_FUNCTION_NAME"))
  );
}

function buildPostgresConfig(env: EnvLike, seed: PostgresSeed): DatabaseConfig {
  const { isProduction } = seed;

  // SSL is required in production. Supabase's shared pooler is the explicit
  // exception: keep TLS encryption, but default to not verifying its certificate chain.
  const sslEnabled = parseBoolean(env, "DB_SSL", isProduction);
  if (isProduction && !sslEnabled) {
    throw new DatabaseConfigurationError(
      `DB_SSL must be enabled in production. Application startup aborted.`,
    );
  }
  const rejectUnauthorized = parseBoolean(
    env,
    "DB_SSL_REJECT_UNAUTHORIZED",
    !isSupabasePoolerTarget(seed),
  );

  return {
    mode: "postgres",
    isProduction,
    url: seed.url,
    host: seed.host ?? "",
    port: seed.port ?? 0,
    username: seed.username ?? "",
    password: seed.password ?? "",
    database: seed.database ?? "",
    schema: readString(env, "DB_SCHEMA") || "public",
    ssl: sslEnabled ? { rejectUnauthorized } : false,
    //
    // حجم الـ pool للـ serverless: كل نسخة Vercel تفتح pool مستقلاً، ومع 10
    // اتصالات لكل نسخة يستنفد الـ pooler حدّه بسرعة فتعلق الطلبات حتى المهلة.
    // لذلك الافتراضي 3 في Vercel/Serverless (يمكن الزيادة عبر DB_POOL_SIZE).
    poolSize: parseInteger(env, "DB_POOL_SIZE", {
      fallback: isServerlessRuntime(env) ? 3 : 10,
      min: 1,
      max: 100,
    }),
    connectTimeoutMs: parseInteger(env, "DB_CONNECT_TIMEOUT_MS", {
      // Vercel يحدّ مدة الاستدعاء؛ انتظار 10 ثوانٍ لاتصال واحد يساوي فشلاً مؤكداً.
      fallback: isServerlessRuntime(env) ? 5000 : 10000,
      min: 1000,
      max: 120000,
    }),
    logging: parseBoolean(env, "DB_LOGGING", false),
    // في الإنتاج: يجب أن تكون الـ Migrations مكتملة قبل قبول الإقلاع (افتراضياً).
    requireMigrations: parseBoolean(
      env,
      "DB_STARTUP_REQUIRE_MIGRATIONS",
      isProduction,
    ),
    startupMaxRetries: parseInteger(env, "DB_STARTUP_MAX_RETRIES", {
      fallback: 5,
      min: 0,
      max: 30,
    }),
    startupRetryDelayMs: parseInteger(env, "DB_STARTUP_RETRY_DELAY_MS", {
      fallback: 2000,
      min: 100,
      max: 60000,
    }),
  };
}

function buildInMemoryConfig(
  isProduction: boolean,
  env: EnvLike,
): DatabaseConfig {
  // حماية مزدوجة: حتى مع التصريح، لا يُسمح بالذاكرة في الإنتاج.
  if (isProduction) {
    throw new DatabaseConfigurationError(
      `In-memory database is never allowed in production. Application startup aborted.`,
    );
  }
  return {
    mode: "in-memory",
    isProduction: false,
    host: "",
    port: 0,
    username: "",
    password: "",
    database: "",
    schema: "public",
    ssl: false,
    poolSize: 0,
    connectTimeoutMs: 0,
    logging: false,
    requireMigrations: false,
    startupMaxRetries: 0,
    startupRetryDelayMs: 0,
  };
}

/** وصف آمن للاتصال للسجلات — لا يحتوي كلمة مرور ولا رابطاً كاملاً. */
export function describeDatabaseTarget(config: DatabaseConfig): string {
  if (config.mode === "in-memory") return "in-memory (test only)";
  if (config.url) {
    try {
      const parsed = new URL(config.url);
      return `${parsed.hostname}:${parsed.port || 5432}/${parsed.pathname.replace(/^\//, "")}`;
    } catch {
      return "postgres (url configured)";
    }
  }
  return `${config.host}:${config.port}/${config.database}`;
}

/**
 * قارئ .env بسيط بلا اعتماديات (لأوامر CLI فقط).
 * لا يستبدل أي متغير موجود في process.env، ويتجاهل التعليقات والقيم الفارغة.
 */
export function loadEnvFiles(
  env: EnvLike = process.env,
  paths: string[] = [".env", "apps/api/.env"],
): void {
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");

  for (const relative of paths) {
    const absolute = path.resolve(process.cwd(), relative);
    if (!fs.existsSync(absolute)) continue;
    const content = fs.readFileSync(absolute, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in env) || env[key] === undefined || env[key] === "") {
        env[key] = value;
      }
    }
  }
}
