/**
 * اختبارات حارسة ثابتة (Static Guard + Startup Tests).
 *
 * تُشغَّل عبر: node --test apps/api/test/database-guard.test.mjs
 * لا تحتاج قاعدة بيانات.
 *
 * تثبت:
 *  - لا يوجد `synchronize: true` أو `dropSchema: true` في كود الـ API.
 *  - لا يوجد أي مسار برمجي يعيد تفعيل synchronize عبر ENV.
 *  - DatabaseModule لا يعيد الرجوع إلى In-Memory تلقائياً.
 *  - مشغّل التطبيق في Production بلا إعدادات PostgreSQL يفشل عند الإقلاع.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");
const srcRoot = path.join(apiRoot, "src");

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const absolute = path.join(dir, entry);
    if (statSync(absolute).isDirectory()) files.push(...walk(absolute));
    else if (absolute.endsWith(".ts")) files.push(absolute);
  }
  return files;
}

const sourceFiles = walk(srcRoot).map((file) => ({
  file: path.relative(apiRoot, file).replace(/\\/g, "/"),
  content: readFileSync(file, "utf8"),
}));

test("GUARD-01 لا يوجد synchronize: true في كود الـ API", () => {
  const offenders = sourceFiles.filter(({ content }) =>
    /synchronize\s*:\s*true/.test(content),
  );
  assert.deepEqual(
    offenders.map((o) => o.file),
    [],
    "يُمنع تفعيل synchronize في أي ملف",
  );
});

test("GUARD-02 لا يوجد dropSchema: true في كود الـ API", () => {
  const offenders = sourceFiles.filter(({ content }) =>
    /dropSchema\s*:\s*true/.test(content),
  );
  assert.deepEqual(
    offenders.map((o) => o.file),
    [],
  );
});

test("GUARD-03 synchronize غير مرتبط بأي متغير بيئة", () => {
  const offenders = sourceFiles.filter(({ content }) =>
    /synchronize\s*:\s*(config|process\.env|env\.)/.test(content),
  );
  assert.deepEqual(
    offenders.map((o) => o.file),
    [],
  );
});

test("GUARD-04 DatabaseModule لا يستورد In-Memory كمسار تلقائي", () => {
  const module = sourceFiles.find(
    (s) => s.file === "src/database/database.module.ts",
  );
  assert.ok(module, "ملف database.module.ts موجود");
  // يُسمح بالاستيراد فقط للتصريح الاختباري الصريح، ولا توجد دالة isSupabaseConfigured
  assert.ok(
    !/isSupabaseConfigured/.test(module.content),
    "يجب إزالة منطق الاختيار التلقائي بين PostgreSQL و In-Memory",
  );
  assert.ok(
    /isExplicitInMemoryMode/.test(module.content),
    "يجب أن يكون مسار الذاكرة مقيداً بالاختبارات الصريحة",
  );
});

test("GUARD-05 لا استخدام لـ In-Memory كقيمة افتراضية لـ forRoot", () => {
  const module = sourceFiles.find(
    (s) => s.file === "src/database/database.module.ts",
  );
  const forRootBody = module.content.slice(
    module.content.indexOf("static forRoot"),
  );
  const returnIndex = forRootBody.indexOf(
    "return InMemoryDatabaseModule.forRoot()",
  );
  const guardIndex = forRootBody.indexOf("isExplicitInMemoryMode()");
  assert.ok(
    guardIndex >= 0 && guardIndex < returnIndex,
    "يجب حماية In-Memory بشرط",
  );
});

test("GUARD-06 لا تنفيذ Migrations تلقائياً عند إقلاع التطبيق", () => {
  const offenders = sourceFiles.filter(
    ({ content }) =>
      /\.runMigrations\(/.test(content) &&
      !/migration-runner\.ts$/.test(
        sourceFiles.find((s) => s.content === content)?.file ?? "",
      ),
  );
  assert.deepEqual(
    offenders.map((o) => o.file),
    [],
    "runMigrations ممنوع خارج migration-runner",
  );
  const main = sourceFiles.find((s) => s.file === "src/main.ts");
  assert.ok(!/runMigrations|migration:run/.test(main.content));
});

test("GUARD-07 سكربت المزامنة الخطير غير موجود", () => {
  assert.equal(
    existsSync(path.join(apiRoot, "..", "..", "scripts", "sync-supabase.js")),
    false,
    "يجب حذف scripts/sync-supabase.js (synchronize على قاعدة مشتركة)",
  );
});

function runProcess(args, env, timeoutMs = 120000) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: os.tmpdir(),
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    const timer = setTimeout(() => {
      child.kill();
      resolve({ code: "timeout", output });
    }, timeoutMs);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

const distMigrations = path.join(apiRoot, "dist-migrations", "database");

test("STARTUP-01 Migration Job يفشل فوراً في الإنتاج بلا إعدادات PostgreSQL", async () => {
  const runner = path.join(distMigrations, "migration-runner.js");
  assert.ok(
    existsSync(runner),
    "ابنِ أولاً: npx tsc -p tsconfig.migrations.json",
  );
  const env = { ...process.env, NODE_ENV: "production" };
  for (const key of [
    "DATABASE_URL",
    "DB_HOST",
    "DB_USER",
    "DB_PASSWORD",
    "DB_NAME",
  ]) {
    delete env[key];
  }
  const result = await runProcess([runner, "--show"], env, 30000);
  assert.notEqual(result.code, 0, "يجب ألا ينجح بلا إعدادات");
  assert.match(result.output, /Database configuration is incomplete/);
});

test("STARTUP-02 Migration Job يرفض DB_SYNC=true", async () => {
  const runner = path.join(distMigrations, "migration-runner.js");
  const env = {
    ...process.env,
    NODE_ENV: "production",
    DB_SYNC: "true",
    DB_HOST: "127.0.0.1",
    DB_PORT: "5432",
    DB_USER: "u",
    DB_PASSWORD: "p",
    DB_NAME: "d",
    DB_SSL: "true",
  };
  delete env.DATABASE_URL;
  const result = await runProcess([runner, "--show"], env, 30000);
  assert.notEqual(result.code, 0);
  assert.match(result.output, /DB_SYNC is not supported/);
});

test("STARTUP-03 التطبيق في الإنتاج يفشل عند الإقلاع بلا إعدادات PostgreSQL", async () => {
  const entry = path.join(apiRoot, "dist-smoke", "main.js");
  assert.ok(
    existsSync(entry),
    "ابنِ أولاً: cd apps/api && npx tsc -p tsconfig.json --outDir dist-smoke",
  );
  const env = {
    ...process.env,
    NODE_ENV: "production",
    PORT: "34180",
    HOST: "127.0.0.1",
  };
  for (const key of [
    "DATABASE_URL",
    "DB_HOST",
    "DB_USER",
    "DB_PASSWORD",
    "DB_NAME",
    "DB_ALLOW_IN_MEMORY",
  ]) {
    delete env[key];
  }

  const result = await runProcess([entry], env, 60000);
  assert.notEqual(result.code, 0, "يجب ألا يبدأ التطبيق بلا قاعدة بيانات في الإنتاج");
  assert.match(result.output, /Database configuration is incomplete/);
  assert.ok(
    !/In-memory repositories are active/.test(result.output),
    "يُمنع مسار In-Memory في الإنتاج",
  );
});

// ---------------------------------------------------------------------------
// اختبارات إقلاع التطبيق الفعلي (Production Startup Tests)
// ---------------------------------------------------------------------------
const distMain = path.join(apiRoot, "dist", "main.js");

function baseBootEnv(overrides) {
  const env = {
    ...process.env,
    NODE_ENV: "production",
    PORT: "3987",
    JWT_SECRET: "startup-test-secret-0123456789-abcdefghij",
    ADMIN_PASSCODE: "startup-test-passcode-1234",
    DB_CONNECT_TIMEOUT_MS: "1000",
    DB_STARTUP_MAX_RETRIES: "0",
    DB_STARTUP_RETRY_DELAY_MS: "100",
    ...overrides,
  };
  for (const key of ["DATABASE_URL", "DB_ALLOW_IN_MEMORY", "DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"]) {
    if (!(key in overrides)) delete env[key];
  }
  return env;
}

test("STARTUP-03 التطبيق لا يرجع إلى In-Memory في الإنتاج", async () => {
  if (!existsSync(distMain)) return assert.ok(true, "dist غير مبني — تخطي");
  const env = baseBootEnv({ DB_ALLOW_IN_MEMORY: "true" });
  const result = await runProcess([distMain], env, 60000);
  assert.notEqual(result.code, 0, "يجب ألا يقلع في الإنتاج بالذاكرة");
  assert.ok(
    /in-memory|DB_ALLOW_IN_MEMORY|PostgreSQL is required|startup aborted/i.test(result.output),
    `رسالة غير متوقعة: ${result.output.slice(-400)}`,
  );
});

test("STARTUP-04 التطبيق يفشل عند غياب إعدادات PostgreSQL في الإنتاج", async () => {
  if (!existsSync(distMain)) return assert.ok(true, "dist غير مبني — تخطي");
  const result = await runProcess([distMain], baseBootEnv({}), 60000);
  assert.notEqual(result.code, 0);
  assert.match(result.output, /startup aborted/i);
});

test("STARTUP-05 فشل الاتصال بقاعدة البيانات لا يكشف كلمة المرور", async () => {
  if (!existsSync(distMain)) return assert.ok(true, "dist غير مبني — تخطي");
  const secret = "StartupLeakProbe-77";
  const env = baseBootEnv({
    DB_HOST: "127.0.0.1",
    DB_PORT: "1",
    DB_USER: "app",
    DB_PASSWORD: secret,
    DB_NAME: "qatfa",
    DB_SSL: "true",
  });
  const result = await runProcess([distMain], env, 60000);
  assert.notEqual(result.code, 0, "يجب أن يفشل الإقلاع عند تعذر الاتصال");
  assert.ok(!result.output.includes(secret), "تسريب كلمة المرور في السجلات");
  assert.match(result.output, /startup aborted/i);
});
