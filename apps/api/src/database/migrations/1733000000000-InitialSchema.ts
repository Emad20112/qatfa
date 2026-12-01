/**
 * Baseline Migration — Schema التأسيسي لمنصة قطفة.
 *
 * الغرض:
 *  - تمثيل كل الـ Entities الموجودة في `apps/api/src/database/entities`
 *    بـ SQL صريح مع كل المفاتيح، القيود، والفهارس.
 *  - تمكين بناء قاعدة بيانات جديدة بالكامل من الصفر عبر "pnpm db:migration:run".
 *  - تبني (Adopt) قاعدة بيانات قائمة أنشأها `synchronize` سابقاً دون تعديل
 *    أي بيانات أو إعادة إنشاء أي جدول.
 *
 * قواعد الأمان:
 *  - إذا كانت القاعدة فارغة (لا جداول في schema التطبيق) → تُنشأ الـ Schema.
 *  - إذا كانت القاعدة تحتوي جميع الجداول المتوقعة → تُسجَّل كمنفّذة فقط
 *    (Baseline Adopt) دون أي تغيير على البيانات.
 *  - إذا كانت القاعدة تحتوي جزءاً من الجداول → تفشل Migration بوضوح
 *    وتطلب مراجعة يدوية؛ لا تُستخدم IF NOT EXISTS لإخفاء اختلاف Schema.
 *
 * التراجع (down): لا يُسقط الجداول. الـ Baseline يمثل Schema قائمة وقد تحتوي
 * بيانات حقيقية؛ الإسقاط يُدار يدوياً بعد نسخة احتياطية معتمدة.
 */
import { MigrationInterface, QueryRunner } from "typeorm";

const EXPECTED_TABLES = [
  "governorates",
  "districts",
  "markets",
  "users",
  "stores",
  "products",
  "reviews",
  "reports",
  "lead_clicks",
  "app_versions",
  "user_sessions",
];

function quoteList(tables: string[]): string {
  return tables.map((table) => `'${table}'`).join(", ");
}

export class InitialSchema1733000000000 implements MigrationInterface {
  name = "InitialSchema1733000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema =
      (queryRunner.connection.options as unknown as { schema?: string }).schema ||
      "public";

    const rows: Array<{ table_name: string }> = await queryRunner.query(
      `SELECT table_name
         FROM information_schema.tables
        WHERE table_schema = $1
          AND table_name = ANY(ARRAY[${quoteList(EXPECTED_TABLES)}])`,
      [schema],
    );
    const existing = new Set(rows.map((row) => row.table_name));

    if (existing.size === EXPECTED_TABLES.length) {
      // BaseLine Adopt: Schema مطابقة موجودة مسبقاً — لا نلمس أي شيء.
      // eslint-disable-next-line no-console
      console.warn(
        "[baseline] Existing schema detected with all expected tables; recording baseline without changes.",
      );
      return;
    }

    if (existing.size > 0) {
      throw new Error(
        `[baseline] Partial schema detected (${[...existing].sort().join(", ")}). ` +
          `Expected either a clean database or a complete existing schema. ` +
          `Refusing to modify an unknown schema automatically; review manually before running migrations.`,
      );
    }

    // مفاتيح UUID الافتراضية تستخدم gen_random_uuid() من نواة PostgreSQL 13+.
    //
    // لماذا لا uuid_generate_v4()؟ لأن uuid-ossp امتداد خارجي، وفي Supabase
    // يُثبَّت في schema «extensions» ولا يُحلّ عندما يُشغَّل TypeORM المهاجرات
    // بـ search_path مخصص — فتفشل كل CREATE TABLE برسالة
    // `function uuid_generate_v4() does not exist`. gen_random_uuid() في
    // pg_catalog ومتاح دائمًا بلا امتداد ولا بحث في search_path.

    await this.createReferenceTables(queryRunner, schema);
    await this.createUserTables(queryRunner, schema);
    await this.createCatalogTables(queryRunner, schema);
    await this.createEngagementTables(queryRunner, schema);
    await this.createSessionTables(queryRunner, schema);
  }

  public async down(): Promise<void> {
    // لا إسقاط في الـ Baseline: قد تحتوي الجداول على بيانات إنتاجية.
    // التراجع اليدوي فقط بعد نسخة احتياطية موثّقة.
  }

  private async createReferenceTables(
    queryRunner: QueryRunner,
    schema: string,
  ): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "${schema}"."governorates" (
        "id" serial NOT NULL,
        "name_ar" varchar(100) NOT NULL,
        "name_en" varchar(100),
        "default_currency" varchar(20) NOT NULL DEFAULT 'YER_OLD',
        "is_active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "UQ_governorates_name_ar" UNIQUE ("name_ar"),
        CONSTRAINT "PK_governorates" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "${schema}"."districts" (
        "id" serial NOT NULL,
        "governorate_id" integer NOT NULL,
        "name_ar" varchar(100) NOT NULL,
        "name_en" varchar(100),
        "is_active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "PK_districts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_districts_governorate" FOREIGN KEY ("governorate_id")
          REFERENCES "${schema}"."governorates"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "${schema}"."markets" (
        "id" serial NOT NULL,
        "district_id" integer NOT NULL,
        "name_ar" varchar(150) NOT NULL,
        "name_en" varchar(150),
        "center_latitude" numeric(10,7),
        "center_longitude" numeric(10,7),
        "boundary_polygon" text,
        "is_active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "PK_markets" PRIMARY KEY ("id"),
        CONSTRAINT "FK_markets_district" FOREIGN KEY ("district_id")
          REFERENCES "${schema}"."districts"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_markets_district_active" ON "${schema}"."markets" ("district_id", "is_active")`,
    );
  }

  private async createUserTables(
    queryRunner: QueryRunner,
    schema: string,
  ): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "${schema}"."users" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "phone_number" varchar(20) NOT NULL,
        "full_name" varchar(100) NOT NULL,
        "role" varchar(20) NOT NULL DEFAULT 'CUSTOMER',
        "avatar_url" varchar(500),
        "governorate_id" integer,
        "is_active" boolean NOT NULL DEFAULT true,
        "token_version" integer NOT NULL DEFAULT 0,
        "fcm_token" varchar(300),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_users_phone_number" UNIQUE ("phone_number"),
        CONSTRAINT "PK_users" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "${schema}"."stores" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "store_name" varchar(150) NOT NULL,
        "slug" varchar(160) NOT NULL,
        "bio" text,
        "logo_url" varchar(500),
        "cover_url" varchar(500),
        "market_id" integer,
        "stall_number" varchar(50),
        "stall_landmark" varchar(255),
        "latitude" numeric(10,7),
        "longitude" numeric(10,7),
        "is_verified_phone" boolean NOT NULL DEFAULT false,
        "is_verified_badge" boolean NOT NULL DEFAULT false,
        "is_open_now" boolean NOT NULL DEFAULT true,
        "phone_call" varchar(20),
        "phone_whatsapp" varchar(20),
        "average_rating" numeric(3,2) NOT NULL DEFAULT 0.0,
        "ratings_count" integer NOT NULL DEFAULT 0,
        "followers_count" integer NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_stores_user_id" UNIQUE ("user_id"),
        CONSTRAINT "UQ_stores_slug" UNIQUE ("slug"),
        CONSTRAINT "PK_stores" PRIMARY KEY ("id"),
        CONSTRAINT "FK_stores_user" FOREIGN KEY ("user_id")
          REFERENCES "${schema}"."users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_stores_market" FOREIGN KEY ("market_id")
          REFERENCES "${schema}"."markets"("id") ON DELETE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_stores_market_open" ON "${schema}"."stores" ("market_id", "is_open_now")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_stores_store_name" ON "${schema}"."stores" ("store_name")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_stores_coordinates" ON "${schema}"."stores" ("latitude", "longitude")`,
    );
  }

  private async createCatalogTables(
    queryRunner: QueryRunner,
    schema: string,
  ): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "${schema}"."products" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "store_id" uuid NOT NULL,
        "title" varchar(150) NOT NULL,
        "qat_type" varchar(100) NOT NULL,
        "quality_grade" varchar(50) NOT NULL DEFAULT 'RUOOS',
        "price" numeric(12,2) NOT NULL,
        "currency" varchar(20) NOT NULL DEFAULT 'YER_OLD',
        "price_unit" varchar(50) NOT NULL DEFAULT 'HABBAH',
        "stock_status" varchar(30) NOT NULL DEFAULT 'AVAILABLE',
        "stock_quantity" integer NOT NULL DEFAULT 1,
        "harvest_region" varchar(150),
        "harvest_time" varchar(100),
        "images" text,
        "blur_hash" varchar(60),
        "drop_date" date NOT NULL DEFAULT CURRENT_DATE,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_products" PRIMARY KEY ("id"),
        CONSTRAINT "FK_products_store" FOREIGN KEY ("store_id")
          REFERENCES "${schema}"."stores"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_products_store_active" ON "${schema}"."products" ("store_id", "is_active")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_products_feed" ON "${schema}"."products" ("is_active", "stock_status", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_products_price" ON "${schema}"."products" ("price", "is_active", "stock_status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_products_drop_date" ON "${schema}"."products" ("drop_date", "is_active", "stock_status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_products_qat_type" ON "${schema}"."products" ("qat_type")`,
    );

    await queryRunner.query(`
      CREATE TABLE "${schema}"."app_versions" (
        "id" serial NOT NULL,
        "platform" varchar(20) NOT NULL DEFAULT 'android',
        "latest_version" varchar(20) NOT NULL,
        "latest_build_number" integer NOT NULL,
        "min_supported_version" varchar(20) NOT NULL,
        "min_supported_build_number" integer NOT NULL,
        "update_type" varchar(20) NOT NULL DEFAULT 'OPTIONAL',
        "title" varchar(200) NOT NULL,
        "release_notes" text NOT NULL,
        "download_url" varchar(500) NOT NULL,
        "apk_size_in_bytes" bigint NOT NULL DEFAULT 15000000,
        "sha256" varchar(64),
        "telegram_channel_url" varchar(500),
        "telegram_post_url" varchar(500),
        "play_store_url" varchar(500),
        "is_active" boolean NOT NULL DEFAULT true,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_app_versions" PRIMARY KEY ("id")
      )
    `);
  }

  private async createEngagementTables(
    queryRunner: QueryRunner,
    schema: string,
  ): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "${schema}"."reviews" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "store_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "rating" integer NOT NULL,
        "comment" text,
        "seller_reply" text,
        "seller_replied_at" timestamptz,
        "is_visible" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_reviews_user_store" UNIQUE ("user_id", "store_id"),
        CONSTRAINT "PK_reviews" PRIMARY KEY ("id"),
        CONSTRAINT "FK_reviews_store" FOREIGN KEY ("store_id")
          REFERENCES "${schema}"."stores"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_reviews_user" FOREIGN KEY ("user_id")
          REFERENCES "${schema}"."users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "${schema}"."reports" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "target_type" varchar(50) NOT NULL,
        "target_id" varchar(64) NOT NULL,
        "reason" varchar(100) NOT NULL,
        "comment" text,
        "contact_phone" varchar(20),
        "status" varchar(50) NOT NULL DEFAULT 'PENDING',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_reports_user_target" UNIQUE ("user_id", "target_type", "target_id"),
        CONSTRAINT "PK_reports" PRIMARY KEY ("id"),
        CONSTRAINT "FK_reports_user" FOREIGN KEY ("user_id")
          REFERENCES "${schema}"."users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "${schema}"."lead_clicks" (
        "id" bigserial NOT NULL,
        "store_id" uuid NOT NULL,
        "product_id" uuid,
        "user_id" uuid,
        "click_type" varchar(20) NOT NULL,
        "ip_hash" varchar(64),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_lead_clicks" PRIMARY KEY ("id"),
        CONSTRAINT "FK_lead_clicks_user" FOREIGN KEY ("user_id")
          REFERENCES "${schema}"."users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_lead_clicks_store_created" ON "${schema}"."lead_clicks" ("store_id", "created_at")`,
    );
  }

  private async createSessionTables(
    queryRunner: QueryRunner,
    schema: string,
  ): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "${schema}"."user_sessions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "platform" varchar(16) NOT NULL DEFAULT 'mobile',
        "scope" varchar(32) NOT NULL DEFAULT 'user',
        "device_id" varchar(128),
        "device_name" varchar(128),
        "refresh_token_hash" varchar(64) NOT NULL,
        "previous_token_hash" varchar(64),
        "token_family_id" uuid NOT NULL,
        "family_version" integer NOT NULL DEFAULT 1,
        "ip_hash" varchar(64),
        "user_agent" varchar(300),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "last_used_at" timestamptz,
        "rotated_at" timestamptz,
        "idle_expires_at" timestamptz NOT NULL,
        "absolute_expires_at" timestamptz NOT NULL,
        "revoked_at" timestamptz,
        "revoke_reason" varchar(40),
        "compromised_at" timestamptz,
        CONSTRAINT "PK_user_sessions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_user_sessions_user" FOREIGN KEY ("user_id")
          REFERENCES "${schema}"."users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_sessions_token_hash" ON "${schema}"."user_sessions" ("refresh_token_hash")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_sessions_user_revoked" ON "${schema}"."user_sessions" ("user_id", "revoked_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_sessions_expires" ON "${schema}"."user_sessions" ("absolute_expires_at")`,
    );
  }
}
