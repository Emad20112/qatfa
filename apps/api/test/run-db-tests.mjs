/**
 * تصحيح بيئة الاختبار على PostgreSQL حقيقي (Supabase):
 * المتغيرات التي تحتاجها اختبارات الـ Migrations/E2E للعمل ضد قاعدة فعلية.
 *
 * الاستخدام:
 *   node apps/api/test/run-db-tests.mjs            # كل اختبارات قاعدة البيانات
 *   node apps/api/test/run-db-tests.mjs migrations # اختبارات المهاجرات فقط
 *
 * يفشل بصوت عالٍ وواضح إذا كانت TEST_DATABASE_URL غير مضبوطة — لا يتخطى بصمت.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");
const repoRoot = path.resolve(apiRoot, "..", "..");

function readEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((line) => line.includes("=") && !line.trim().startsWith("#"))
      .map((line) => {
        const idx = line.indexOf("=");
        return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
      }),
  );
}

const env = {
  ...readEnvFile(path.join(repoRoot, ".env")),
  ...readEnvFile(path.join(apiRoot, ".env")),
};

const testUrl =
  process.env.TEST_DATABASE_URL || env.TEST_DATABASE_URL || env.DATABASE_URL;
if (!testUrl) {
  console.error(
    "TEST_DATABASE_URL غير مضبوط. اضبطه (أو DATABASE_URL) لقاعدة اختبار منفصلة.",
  );
  process.exit(1);
}

const scope = process.argv[2] || "all";
const files =
  scope === "migrations"
    ? ["test/database-migrations.test.mjs"]
    : ["test/database-migrations.test.mjs", "test/interactions-e2e.test.mjs"];

// OPTIONAL: لا نمرّر APP secrets؛ الاختبارات تعتمد على ما تضبطه بنفسها.
const child = spawnSync(
  process.execPath,
  ["--test", "--test-concurrency=1", ...files],
  {
    cwd: apiRoot,
    stdio: "inherit",
    env: {
      ...process.env,
      TEST_DATABASE_URL: testUrl,
      DATABASE_URL: "",
      DB_ALLOW_IN_MEMORY: "false",
      NODE_ENV: "test",
    },
  },
);

process.exit(child.status ?? 1);
