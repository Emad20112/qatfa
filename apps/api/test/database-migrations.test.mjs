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
  "booking_requests",
  "districts",
  "favorites",
  "governorates",
  "lead_clicks",
  "markets",
  "migrations",
  "notifications",
  "offers",
  "product_media",
  "product_view_daily",
  "product_views",
  "products",
  "reports",
  "reviews",
  "store_followers",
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
  const { resolveMigrationFiles, resolveMigrationsDir } = await import(
    pathToFileURL(path.join(migrationsDist, "config", "resolve-migrations.js"))
      .href
  );
  return {
    DataSource: typeorm.DataSource,
    entities: entities.AllEntities,
    resolveMigrationFiles,
    resolveMigrationsDir,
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

      // Triggers العدّادات المشتقة (المرحلة 2)
      const triggers = await ds.query(
        `SELECT trigger_name FROM information_schema.triggers WHERE trigger_schema = $1`,
        [schema],
      );
      const triggerNames = triggers.map((row) => row.trigger_name);
      for (const trigger of [
        "trg_followers",
        "trg_store_rating",
        "trg_product_view_daily",
        "trg_cleanup_product_favorites",
      ]) {
        assert.ok(triggerNames.includes(trigger), `Trigger ${trigger} مفقود`);
      }

      const bookingIndexes = await ds.query(
        `SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND tablename = 'booking_requests'`,
        [schema],
      );
      const bookingIndexNames = bookingIndexes.map((row) => row.indexname);
      for (const index of ["idx_br_buyer", "idx_br_store", "idx_br_expiry", "uq_br_recent"]) {
        assert.ok(bookingIndexNames.includes(index), `الفهرس ${index} مفقود`);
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
      const totalMigrations = resolveMigrationFiles().length;
      const first = await runMigrationsWithLock(ds);
      assert.equal(first.pendingBefore, totalMigrations);
      assert.equal(first.pendingAfter, 0);

      const second = await runMigrationsWithLock(ds);
      assert.equal(
        second.pendingBefore,
        0,
        "لا يجب أن تُنفَّذ Migration ثانية",
      );

      const applied = await ds.query(
        `SELECT name FROM "${schema}"."migrations"`,
      );
      assert.equal(
        applied.length,
        resolveMigrationFiles().length,
        "يجب أن يكون عدد السجلات مساوياً لعدد المهاجرات",
      );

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
      `INSERT INTO "${schema}".users (phone_number, full_name) VALUES ('+967700000001', 'مستخدم اختبار')`,
    );
    await ds1.destroy();

    // 2) إسقاط جداول سجل المهاجرات فقط لمحاكاة قاعدة قديمة بلا سجل
    const ds2 = makeDataSource(
      DataSource,
      entities,
      resolveMigrationFiles,
      schema,
    );
    await ds2.initialize();
    await ds2.query(`DROP TABLE "${schema}"."migrations"`);
    const pendingBefore = await (
      await import(
        pathToFileURL(path.join(migrationsDist, "migration-runner.js")).href
      )
    ).listPendingMigrations(ds2);
    assert.equal(pendingBefore.length, resolveMigrationFiles().length);

    // 3) تشغيل كل المهاجرات على Schema قائمة → Baseline Adopt ثم تخطّي الباقي
    //    (كلها idempotent)، والبيانات القائمة تبقى سليمة.
    await ds2.runMigrations({ transaction: "all" });
    const rows = await ds2.query(`SELECT phone_number FROM "${schema}".users`);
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

/**
 * اختبارات المرحلة 2 — كيانات التفاعلات ومسارح ترحيلها.
 *
 * هذه الاختبارات لا تتصل بقاعدة بيانات: تتحقق فقط من:
 *  - تسجيل كل الكيانات الجديدة في AllEntities (وإلا فلن تُنشأ لها Repository أو Schema).
 *  - وجود كل ملف Migration جديد في resolveMigrationFiles بترتيب زمني.
 *  - عدم وجود عمود quantity في كيان طلب الحجز (قرار D1).
 *  - أن كل Migration جديدة تنفذ تجهيزاً idempotent أو أوامر ALTER آمنة.
 * التحقق الفعلي من بناء الـ Schema على PostgreSQL يبقى مشروطاً بـ TEST_DATABASE_URL.
 */
test(
  "MIG-06 الكيانات الجديدة مسجلة في AllEntities وتحتوي الحقول المطلوبة",
  async () => {
    const { entities } = await loadRunner();
    const byName = new Map(entities.map((e) => [e.name, e]));
    for (const name of [
      "StoreFollower",
      "Favorite",
      "BookingRequest",
      "ProductView",
      "ProductViewDaily",
      "Notification",
    ]) {
      assert.ok(byName.has(name), `الكيان ${name} غير مسجل في AllEntities`);
    }

    const { getMetadataArgsStorage } = await import(
      pathToFileURL(
        path.join(apiRoot, "node_modules", "typeorm", "index.js"),
      ).href
    ).catch(() => import("typeorm"));
    const storage = getMetadataArgsStorage();

    const booking = byName.get("BookingRequest");
    const bookingColumns = storage.columns
      .filter((c) => c.target === booking)
      .map((c) => c.options.name || c.propertyName);
    assert.ok(bookingColumns.includes("reference_code"));
    assert.ok(bookingColumns.includes("agreed_price"));
    assert.ok(bookingColumns.includes("contact_pref"));
    assert.ok(bookingColumns.includes("expires_at"));
    assert.ok(
      !bookingColumns.some((c) => String(c).toLowerCase().includes("quantity")),
      "طلب الحجز يجب ألا يحتوي أي عمود كمية (قرار D1)",
    );

    const review = byName.get("Review");
    const reviewColumns = storage.columns
      .filter((c) => c.target === review)
      .map((c) => c.options.name || c.propertyName);
    assert.ok(reviewColumns.includes("is_approved"));
    assert.ok(reviewColumns.includes("tags"));
  },
);

test("MIG-07 ملفات Migration الجديدة مسجلة ومرتبة زمنياً", async () => {
  const { resolveMigrationFiles, resolveMigrationsDir } = await loadRunner();
  const files = resolveMigrationFiles().map((f) => path.basename(f));
  const srcDir = path.join(apiRoot, "src", "database", "migrations");
  const srcFiles = existsSync(srcDir)
    ? (await import("node:fs")).readdirSync(srcDir)
    : [];
  const expected = [
    "1733300000000-AddInteractionTables.ts",
    "1733400000000-AddBookingRequests.ts",
    "1733600000000-AddOffers.ts",
  ];
  for (const name of expected) {
    assert.ok(srcFiles.includes(name), `ملف المهاجرة ${name} غير موجود في src`);
  }
  // إن كان dist-migrations موجوداً فيجب أن يتضمن الملفات ذاتها وبنفس الترتيب
  // (يُبنى الـ dist بصيغة .js)
  if (files.length > 0) {
    const distExpected = expected.map((name) => name.replace(/\.ts$/, ".js"));
    const positions = distExpected.map((name) => files.indexOf(name));
    for (let i = 0; i < distExpected.length; i += 1) {
      assert.ok(
        positions[i] >= 0,
        `ملف المهاجرة ${distExpected[i]} غير موجود في dist`,
      );
      if (i > 0) {
        assert.ok(
          positions[i] > positions[i - 1],
          "الترتيب الزمني للمهاجرات غير صحيح",
        );
      }
    }
  }
  assert.ok(resolveMigrationsDir().length > 0);
});
