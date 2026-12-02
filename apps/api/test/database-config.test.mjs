/**
 * اختبارات إعدادات قاعدة البيانات (Configuration Tests).
 *
 * تُشغَّل عبر: node --test apps/api/test/database-config.test.mjs
 * تتطلب بناء dist-migrations أولاً (npm run build:migrations في apps/api).
 *
 * تثبت:
 *  - رفض إعدادات PostgreSQL الناقصة في الإنتاج.
 *  - رفض القيم غير الصالحة (port, boolean, password فارغ).
 *  - عدم وجود Fallback تلقائي (لا in-memory في الإنتاج).
 *  - عدم إمكانية تفعيل synchronize / dropSchema عبر متغيرات البيئة.
 *  - أن buildTypeOrmOptions تُنتج synchronize=false و dropSchema=false دائماً.
 *  - عدم تسريب الأسرار في وصف الاتصال.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");
const distRoot = path.join(apiRoot, "dist-migrations", "database", "config");

async function loadConfigModule() {
  assert.ok(
    existsSync(path.join(distRoot, "database.config.js")),
    "ابنِ المشروع أولاً: cd apps/api && npx tsc -p tsconfig.migrations.json",
  );
  return import(pathToFileURL(path.join(distRoot, "database.config.js")).href);
}

async function loadOptionsModule() {
  return import(
    pathToFileURL(path.join(distRoot, "data-source.options.js")).href
  );
}

const PROD_BASE = {
  NODE_ENV: "production",
  DB_HOST: "db.internal",
  DB_PORT: "5432",
  DB_USER: "qatfa_app",
  DB_PASSWORD: "s3cure-Passw0rd",
  DB_NAME: "qatfa_db",
  DB_SSL: "true",
};

test("CFG-01 يقبل إعدادات إنتاج مكتملة", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const config = loadDatabaseConfig(PROD_BASE);
  assert.equal(config.mode, "postgres");
  assert.equal(config.isProduction, true);
  assert.equal(config.host, "db.internal");
  assert.equal(config.port, 5432);
  assert.deepEqual(config.ssl, { rejectUnauthorized: true });
});

test("CFG-02 يرفض غياب DB_HOST في الإنتاج", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const env = { ...PROD_BASE };
  delete env.DB_HOST;
  assert.throws(() => loadDatabaseConfig(env), /DB_HOST is required/);
});

test("CFG-03 يرفض غياب DB_PASSWORD (لا كلمة مرور افتراضية)", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const env = { ...PROD_BASE, DB_PASSWORD: "" };
  assert.throws(() => loadDatabaseConfig(env), /DB_PASSWORD is required/);
});

test("CFG-04 يرفض DB_PORT غير صالح أو خارج النطاق", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  assert.throws(
    () => loadDatabaseConfig({ ...PROD_BASE, DB_PORT: "abc" }),
    /DB_PORT must be an integer/,
  );
  assert.throws(
    () => loadDatabaseConfig({ ...PROD_BASE, DB_PORT: "0" }),
    /DB_PORT must be between/,
  );
  assert.throws(
    () => loadDatabaseConfig({ ...PROD_BASE, DB_PORT: "70000" }),
    /DB_PORT must be between/,
  );
});

test("CFG-05 يرفض DB_POOL_SIZE خارج النطاق", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  assert.throws(
    () => loadDatabaseConfig({ ...PROD_BASE, DB_POOL_SIZE: "500" }),
    /DB_POOL_SIZE must be between/,
  );
});

test("CFG-06 يرفض DB_SSL=false في الإنتاج", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  assert.throws(
    () => loadDatabaseConfig({ ...PROD_BASE, DB_SSL: "false" }),
    /DB_SSL must be enabled in production/,
  );
});

test("CFG-07 يرفض NODE_ENV غير معروف", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  assert.throws(
    () => loadDatabaseConfig({ ...PROD_BASE, NODE_ENV: "staging" }),
    /NODE_ENV is invalid/,
  );
});

test("CFG-08 يرفض تفعيل DB_SYNC نهائياً (في كل البيئات)", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  for (const value of ["true", "1", "yes", "on"]) {
    assert.throws(
      () => loadDatabaseConfig({ ...PROD_BASE, DB_SYNC: value }),
      /DB_SYNC is not supported/,
      `DB_SYNC=${value} يجب أن يُرفض`,
    );
  }
});

test("CFG-09 يرفض تفعيل dropSchema", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  assert.throws(
    () => loadDatabaseConfig({ ...PROD_BASE, DB_DROP_SCHEMA: "true" }),
    /DB_DROP_SCHEMA is not supported/,
  );
});

test("CFG-10 لا In-Memory في الإنتاج حتى مع تصريح صريح", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  assert.throws(
    () => loadDatabaseConfig({ ...PROD_BASE, DB_ALLOW_IN_MEMORY: "true" }),
    /only permitted when NODE_ENV=test/,
  );
});

test("CFG-11 لا In-Memory في التطوير (بدون تصريح اختباري)", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  // في التطوير بلا إعدادات PostgreSQL: يجب الفشل، لا الرجوع للذاكرة.
  assert.throws(
    () => loadDatabaseConfig({ NODE_ENV: "development" }),
    /DB_HOST is required/,
  );
});

test("CFG-12 In-Memory مسموح فقط في الاختبارات المعزولة", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const config = loadDatabaseConfig({
    NODE_ENV: "test",
    DB_ALLOW_IN_MEMORY: "true",
  });
  assert.equal(config.mode, "in-memory");
  assert.equal(config.isProduction, false);
});

test("CFG-13 يرفض DATABASE_URL بصيغة غير postgres", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  assert.throws(
    () =>
      loadDatabaseConfig({
        NODE_ENV: "production",
        DATABASE_URL: "mysql://u:p@h/d",
      }),
    /must start with postgres/,
  );
});

test("CFG-14 يقبل DATABASE_URL كبديل كامل", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const config = loadDatabaseConfig({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://user:pass@db.example.com:5432/qatfa",
    DB_SSL: "true",
  });
  assert.equal(config.mode, "postgres");
  assert.match(config.url, /^postgresql:\/\//);
});

test("CFG-15 يرفض DATABASE_URL بقيم placeholder", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  assert.throws(
    () =>
      loadDatabaseConfig({
        NODE_ENV: "production",
        DATABASE_URL:
          "postgresql://postgres.your-project:[YOUR_SUPABASE_DB_PASSWORD]@host:6543/postgres",
        DB_SSL: "true",
      }),
    /placeholder/,
  );
});

test("CFG-16 وصف الاتصال لا يكشف كلمة المرور", async () => {
  const { loadDatabaseConfig, describeDatabaseTarget } =
    await loadConfigModule();
  const config = loadDatabaseConfig({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://user:SuperSecret@db.example.com:5432/qatfa",
    DB_SSL: "true",
  });
  const description = describeDatabaseTarget(config);
  assert.ok(!description.includes("SuperSecret"), "يجب ألا تظهر كلمة المرور");
  assert.equal(description, "db.example.com:5432/qatfa");
});

test("CFG-17 buildTypeOrmOptions تُثبت synchronize=false و dropSchema=false دائماً", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const { buildTypeOrmOptions } = await loadOptionsModule();
  const config = loadDatabaseConfig(PROD_BASE);
  const options = buildTypeOrmOptions(config);
  assert.equal(options.synchronize, false);
  assert.equal(options.dropSchema, false);
  assert.equal(options.migrationsRun, false);
  assert.equal(options.type, "postgres");
});

test("CFG-18 DB_LOGGING لا يفعّل تسجيل الاستعلامات (لا تسريب بيانات)", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const { buildTypeOrmOptions } = await loadOptionsModule();
  const config = loadDatabaseConfig({ ...PROD_BASE, DB_LOGGING: "true" });
  const options = buildTypeOrmOptions(config);
  assert.ok(Array.isArray(options.logging));
  assert.ok(!options.logging.includes("query"), "تسجيل الاستعلامات محظور");
});

test("CFG-19 Supabase pooler URL uses encrypted TLS without certificate verification by default", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const config = loadDatabaseConfig({
    NODE_ENV: "production",
    DATABASE_URL:
      "postgresql://user:pass@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres",
  });
  assert.deepEqual(config.ssl, { rejectUnauthorized: false });
});

test("CFG-20 Supabase pooler host supports split database settings", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const config = loadDatabaseConfig({
    ...PROD_BASE,
    DB_HOST: "aws-1-ap-southeast-1.pooler.supabase.com",
  });
  assert.deepEqual(config.ssl, { rejectUnauthorized: false });
});

test("CFG-21 non-Supabase hosts keep certificate verification enabled", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const config = loadDatabaseConfig(PROD_BASE);
  assert.deepEqual(config.ssl, { rejectUnauthorized: true });
});

test("CFG-22 near-match hostnames do not receive the Supabase TLS exception", async () => {
  const { loadDatabaseConfig } = await loadConfigModule();
  const config = loadDatabaseConfig({
    ...PROD_BASE,
    DB_HOST: "aws-1.pooler.supabase.com.attacker.example",
  });
  assert.deepEqual(config.ssl, { rejectUnauthorized: true });
});
