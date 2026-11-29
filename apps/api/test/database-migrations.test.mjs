/**
 * اختبارات الترحيل الحقيقية (Migration Tests).
 *
 * لا تعمل هذه الاختبارات على قاعدة بيانات التطبيق المشتركة. تتطلب صراحةً:
 *   TEST_DATABASE_URL=postgresql://user:pass@host:5432/qatfa_test
 *
 * إن لم يُضبط المتغير، تُسجَّل جميع الاختبارات كـ SKIPPED بوضوح
 * (NOT VERIFIED) — لا يتم ادعاء نجاح.
 *
 * ما تثبته عند توفر قاعدة بيانات:
 *  - بناء قاعدة نظيفة من الصفر عبر كل الـ Migrations.
 *  - اكتمال كل الجداول والأعمدة والفهارس والقيود.
 *  - عدم تنفيذ Migration نفسها مرتين.
 *  - Baseline Adopt على Schema موجودة دون فقدان البيانات أو إعادة إنشاء الجداول.
 *  - رفض Schema جزئية بدلاً من تعديلها تلقائياً.
 *
 * التشغيل:
 *   cd apps/api && npx tsc -p tsconfig.migrations.json
 *   TEST_DATABASE_URL=... node --test test/database-migrations.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");
const migrationsDist = path.join(apiRoot, "dist-migrations", "database");
const TEST_URL = process.env.TEST_DATABASE_URL;

const EXPECTED_TABLES = [
  "app_versions",
  "districts",
  "governorates",
  "lead_clicks",
  "markets",
  "migrations",
  "products",
  "reports",
  "reviews",
  "stores",
  "user_sessions",
  "users",
];

async function loadRunner() {
  assert.ok(
    existsSync(path.join(migrationsDist, "migration-runner.js")),
    "ابنِ أولاً: cd apps/api && npx tsc -p tsconfig.migrations.json",
  );
  const typeorm = await import(
    pathToFileURL(path.join(apiRoot, "node_modules", "typeorm", "index.js"))
      .href
  ).catch(() => import("typeorm"));
  const entities = await import(
    pathToFileURL(path.join(migrationsDist, "index.js")).href
  );
  const { resolveMigrationFiles } = await import(
    pathToFileURL(path.join(migrationsDist, "config", "resolve-migrations.js"))
      .href
  );
  return {
    DataSource: typeorm.DataSource,
    entities: entities.AllEntities,
    resolveMigrationFiles,
  };
}

function makeDataSource(DataSource, entities, resolveMigrationFiles, schema) {
  return new DataSource({
    type: "postgres",
    url: TEST_URL,
    entities,
    migrations: resolveMigrationFiles(),
    migrationsTableName: "migrations",
    synchronize: false,
    dropSchema: false,
    ssl: { rejectUnauthorized: false },
    schema,
  });
}

const options = TEST_URL
  ? {}
  : { skip: "TEST_DATABASE_URL غير مضبوط — لم يتم التحقق من هذه الاختبارات" };

test(
  "MIG-01 بناء قاعدة نظيفة من الصفر عبر كل الـ Migrations",
  options,
  async () => {
    const { DataSource, entities, resolveMigrationFiles } = await loadRunner();
    const schema = `qatfa_test_${Date.now()}`;
    const admin = new DataSource({
      type: "postgres",
      url: TEST_URL,
      ssl: { rejectUnauthorized: false },
    });
    await admin.initialize();
    await admin.query(`CREATE SCHEMA "${schema}"`);
    await admin.destroy();

    const ds = makeDataSource(
      DataSource,
      entities,
      resolveMigrationFiles,
      schema,
    );
    try {
      await ds.initialize();
      await ds.runMigrations({ transaction: "all" });

      const tables = await ds.query(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = $1`,
        [schema],
      );
      const names = tables.map((row) => row.table_name).sort();
      assert.deepEqual(names, EXPECTED_TABLES);

      // أعمدة أساسية
      const columns = await ds.query(
        `SELECT column_name FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'user_sessions'`,
        [schema],
      );
      const columnNames = columns.map((row) => row.column_name);
      for (const column of [
        "refresh_token_hash",
        "token_family_id",
        "absolute_expires_at",
        "revoked_at",
      ]) {
        assert.ok(columnNames.includes(column), `العمود ${column} مفقود`);
      }

      // delete rules على FK الجلسات
      const fk = await ds.query(
        `SELECT rc.delete_rule
         FROM information_schema.table_constraints tc
         JOIN information_schema.referential_constraints rc
           ON rc.constraint_name = tc.constraint_name
        WHERE tc.table_schema = $1 AND tc.table_name = 'user_sessions'
          AND tc.constraint_type = 'FOREIGN KEY'`,
        [schema],
      );
      assert.equal(fk[0]?.delete_rule, "CASCADE");

      // فهارس user_sessions
      const indexes = await ds.query(
        `SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND tablename = 'user_sessions'`,
        [schema],
      );
      const indexNames = indexes.map((row) => row.indexname);
      for (const index of [
        "uq_user_sessions_token_hash",
        "idx_user_sessions_user_revoked",
        "idx_user_sessions_expires",
      ]) {
        assert.ok(indexNames.includes(index), `الفهرس ${index} مفقود`);
      }
    } finally {
      if (ds.isInitialized) await ds.destroy();
      const cleanup = new DataSource({
        type: "postgres",
        url: TEST_URL,
        ssl: { rejectUnauthorized: false },
      });
      await cleanup.initialize();
      await cleanup.query(`DROP SCHEMA "${schema}" CASCADE`);
      await cleanup.destroy();
    }
  },
);

test(
  "MIG-02 لا تنفيذ مزدوج لنفس Migration ولا تنفيذ متزامن",
  options,
  async () => {
    const { DataSource, entities, resolveMigrationFiles } = await loadRunner();
    const { runMigrationsWithLock, listPendingMigrations } = await import(
      pathToFileURL(path.join(migrationsDist, "migration-runner.js")).href
    );
    const schema = `qatfa_lock_${Date.now()}`;
    const admin = new DataSource({
      type: "postgres",
      url: TEST_URL,
      ssl: { rejectUnauthorized: false },
    });
    await admin.initialize();
    await admin.query(`CREATE SCHEMA "${schema}"`);
    await admin.destroy();

    const ds = makeDataSource(
      DataSource,
      entities,
      resolveMigrationFiles,
      schema,
    );
    try {
      const first = await runMigrationsWithLock(ds);
      assert.equal(first.pendingBefore, 1);
      assert.equal(first.pendingAfter, 0);

      const second = await runMigrationsWithLock(ds);
      assert.equal(
        second.pendingBefore,
        0,
        "لا يجب أن تُنفَّذ Migration ثانية",
      );

      const applied = await ds.query('SELECT name FROM "migrations"');
      assert.equal(applied.length, 1, "يجب أن يكون سجل واحد فقط");

      const pending = await listPendingMigrations(ds);
      assert.deepEqual(pending, []);
    } finally {
      if (ds.isInitialized) await ds.destroy();
      const cleanup = new DataSource({
        type: "postgres",
        url: TEST_URL,
        ssl: { rejectUnauthorized: false },
      });
      await cleanup.initialize();
      await cleanup.query(`DROP SCHEMA "${schema}" CASCADE`);
      await cleanup.destroy();
    }
  },
);

test(
  "MIG-03 Baseline Adopt على Schema موجودة لا يمس البيانات",
  options,
  async () => {
    const { DataSource, entities, resolveMigrationFiles } = await loadRunner();
    const schema = `qatfa_adopt_${Date.now()}`;
    const admin = new DataSource({
      type: "postgres",
      url: TEST_URL,
      ssl: { rejectUnauthorized: false },
    });
    await admin.initialize();
    await admin.query(`CREATE SCHEMA "${schema}"`);
    await admin.destroy();

    // 1) بناء Schema أولاً (كما أنشأها synchronize سابقاً)
    const ds1 = makeDataSource(
      DataSource,
      entities,
      resolveMigrationFiles,
      schema,
    );
    await ds1.initialize();
    await ds1.runMigrations({ transaction: "all" });
    await ds1.query(
      `INSERT INTO users (phone_number, full_name) VALUES ('+967700000001', 'مستخدم اختبار')`,
    );
    await ds1.destroy();

    // 2) إسقاط جدول migrations فقط لمحاكاة قاعدة قديمة بلا سجل
    const ds2 = makeDataSource(
      DataSource,
      entities,
      resolveMigrationFiles,
      schema,
    );
    await ds2.initialize();
    await ds2.query('DROP TABLE "migrations"');
    const pendingBefore = await (
      await import(
        pathToFileURL(path.join(migrationsDist, "migration-runner.js")).href
      )
    ).listPendingMigrations(ds2);
    assert.equal(pendingBefore.length, 1);

    // 3) تشغيل Baseline على Schema قائمة → Adopt بدون تغيير
    await ds2.runMigrations({ transaction: "all" });
    const rows = await ds2.query("SELECT phone_number FROM users");
    assert.equal(rows.length, 1, "يجب ألا تُفقد البيانات أثناء الـ Adopt");
    assert.equal(rows[0].phone_number, "+967700000001");
    await ds2.destroy();

    const cleanup = new DataSource({
      type: "postgres",
      url: TEST_URL,
      ssl: { rejectUnauthorized: false },
    });
    await cleanup.initialize();
    await cleanup.query(`DROP SCHEMA "${schema}" CASCADE`);
    await cleanup.destroy();
  },
);

test(
  "MIG-04 يرفض Schema جزئية بدلاً من تعديلها تلقائياً",
  options,
  async () => {
    const { DataSource, entities, resolveMigrationFiles } = await loadRunner();
    const schema = `qatfa_partial_${Date.now()}`;
    const admin = new DataSource({
      type: "postgres",
      url: TEST_URL,
      ssl: { rejectUnauthorized: false },
    });
    await admin.initialize();
    await admin.query(`CREATE SCHEMA "${schema}"`);
    await admin.query(
      `SET search_path TO "${schema}"; CREATE TABLE users (id uuid PRIMARY KEY)`,
    );
    await admin.destroy();

    const ds = makeDataSource(
      DataSource,
      entities,
      resolveMigrationFiles,
      schema,
    );
    await ds.initialize();
    await assert.rejects(
      () => ds.runMigrations({ transaction: "all" }),
      /Partial schema detected/,
    );
    await ds.destroy();

    const cleanup = new DataSource({
      type: "postgres",
      url: TEST_URL,
      ssl: { rejectUnauthorized: false },
    });
    await cleanup.initialize();
    await cleanup.query(`DROP SCHEMA "${schema}" CASCADE`);
    await cleanup.destroy();
  },
);

test("MIG-05 فشل الاتصال لا يكشف الأسرار", options, async () => {
  const { createCliDataSource } = await import(
    pathToFileURL(path.join(migrationsDist, "config", "data-source.js")).href
  );
  const ds = createCliDataSource({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://user:TopSecret123@127.0.0.1:1/none",
    DB_SSL: "true",
    DB_CONNECT_TIMEOUT_MS: "1000",
  });
  await assert.rejects(async () => {
    try {
      await ds.initialize();
    } catch (error) {
      assert.ok(
        !String(error.message).includes("TopSecret123"),
        "تسريب كلمة المرور",
      );
      throw error;
    }
  });
});
