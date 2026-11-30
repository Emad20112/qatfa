/**
 * Migration: جداول تفاعلات المتابعة والمفضلة والمشاهدات والإشعارات
 * + إصلاح جدول التقييمات + Triggers العدّادات المشتقة.
 *
 * المرحلة 2 من docs/ROADMAP_FOLLOW_BOOKING_INTERACTIONS.md (3.1 / 3.2 / 3.4 / 3.5 / 3.6)
 *
 * المخرجات:
 *  - store_followers + Trigger مزامنة stores.followers_count
 *  - favorites (STORE | PRODUCT)
 *  - product_views + product_view_daily + Trigger تجميع المشاهدات
 *  - notifications
 *  - reviews.is_approved / reviews.tags + Trigger مزامنة متوسط التقييم
 *  - Trigger حذف مفضلة المنتج بعد حذفه (target_id متعدد الأشكال بلا FK)
 *  - مزامنة أولية لـ followers_count / average_rating / ratings_count
 *
 * قواعد الأمان:
 *  - كل الأوامر idempotent (IF NOT EXISTS / DROP TRIGGER IF EXISTS قبل الإنشاء)
 *    حتى لا تفشل على Environment سبق أن طبقت جزءاً منها يدوياً.
 *  - لا حذف أي عمود أو بيانات قائمة.
 *  - كل العدّادات تُدار في قاعدة البيانات فقط، ولا يكتبها كود التطبيق.
 */
import { MigrationInterface, QueryRunner } from "typeorm";

const RATING_TRIGGER_FN = "fn_sync_store_rating";
const FOLLOWERS_TRIGGER_FN = "fn_sync_followers_count";
const VIEW_DAILY_TRIGGER_FN = "fn_aggregate_product_view";
const FAVORITE_CLEANUP_TRIGGER_FN = "fn_cleanup_product_favorites";

export class AddInteractionTables1733300000000 implements MigrationInterface {
  name = "AddInteractionTables1733300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = this.schemaOf(queryRunner);
    const t = (name: string) => `"${schema}"."${name}"`;
    const fn = (name: string) => `"${schema}"."${name}"`;

    // ── 3.1 store_followers ──────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${t("store_followers")} (
        "id" bigserial NOT NULL,
        "user_id" uuid NOT NULL,
        "store_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_store_followers" PRIMARY KEY ("id"),
        CONSTRAINT "uq_follow_user_store" UNIQUE ("user_id", "store_id"),
        CONSTRAINT "FK_store_followers_user" FOREIGN KEY ("user_id")
          REFERENCES ${t("users")}("id") ON DELETE CASCADE,
        CONSTRAINT "FK_store_followers_store" FOREIGN KEY ("store_id")
          REFERENCES ${t("stores")}("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_follow_user" ON ${t("store_followers")} ("user_id", "created_at" DESC)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_follow_store" ON ${t("store_followers")} ("store_id", "created_at" DESC)`,
    );

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION ${fn(FOLLOWERS_TRIGGER_FN)}() RETURNS TRIGGER
      LANGUAGE plpgsql
      SET search_path = "${schema}", pg_temp
      AS $fn$
      BEGIN
        IF TG_OP = 'INSERT' THEN
          UPDATE stores SET followers_count = followers_count + 1 WHERE id = NEW.store_id;
        ELSIF TG_OP = 'DELETE' THEN
          UPDATE stores SET followers_count = GREATEST(followers_count - 1, 0) WHERE id = OLD.store_id;
        END IF;
        RETURN NULL;
      END $fn$;
    `);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_followers" ON ${t("store_followers")}`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_followers"
      AFTER INSERT OR DELETE ON ${t("store_followers")}
      FOR EACH ROW EXECUTE FUNCTION ${fn(FOLLOWERS_TRIGGER_FN)}()
    `);

    // ── 3.2 favorites ────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${t("favorites")} (
        "id" bigserial NOT NULL,
        "user_id" uuid NOT NULL,
        "target_type" varchar(10) NOT NULL,
        "target_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_favorites" PRIMARY KEY ("id"),
        CONSTRAINT "uq_favorite" UNIQUE ("user_id", "target_type", "target_id"),
        CONSTRAINT "ck_favorites_target_type" CHECK ("target_type" IN ('STORE','PRODUCT')),
        CONSTRAINT "FK_favorites_user" FOREIGN KEY ("user_id")
          REFERENCES ${t("users")}("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_fav_target" ON ${t("favorites")} ("target_type", "target_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_fav_user" ON ${t("favorites")} ("user_id", "created_at" DESC)`,
    );

    // حذف مفضلة المنتج بعد حذفه (target_id متعدد الأشكال بلا مفتاح أجنبي)
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION ${fn(FAVORITE_CLEANUP_TRIGGER_FN)}() RETURNS TRIGGER
      LANGUAGE plpgsql
      SET search_path = "${schema}", pg_temp
      AS $fn$
      BEGIN
        DELETE FROM favorites WHERE target_type = 'PRODUCT' AND target_id = OLD.id;
        RETURN NULL;
      END $fn$;
    `);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_cleanup_product_favorites" ON ${t("products")}`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_cleanup_product_favorites"
      AFTER DELETE ON ${t("products")}
      FOR EACH ROW EXECUTE FUNCTION ${fn(FAVORITE_CLEANUP_TRIGGER_FN)}()
    `);

    // ── 3.4 product_views + product_view_daily ───────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${t("product_views")} (
        "id" bigserial NOT NULL,
        "product_id" uuid NOT NULL,
        "store_id" uuid NOT NULL,
        "viewer_key" varchar(64) NOT NULL,
        "viewed_on" date NOT NULL DEFAULT CURRENT_DATE,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_views" PRIMARY KEY ("id"),
        CONSTRAINT "uq_view_day" UNIQUE ("product_id", "viewer_key", "viewed_on"),
        CONSTRAINT "FK_product_views_product" FOREIGN KEY ("product_id")
          REFERENCES ${t("products")}("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_views_store_day" ON ${t("product_views")} ("store_id", "viewed_on")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${t("product_view_daily")} (
        "store_id" uuid NOT NULL,
        "product_id" uuid NOT NULL,
        "day" date NOT NULL,
        "views" integer NOT NULL DEFAULT 0,
        CONSTRAINT "PK_product_view_daily" PRIMARY KEY ("store_id", "product_id", "day")
      )
    `);

    // التجميع اليومي عند نجاح الإدخال فقط (dedupe مضمون بقيد uq_view_day)
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION ${fn(VIEW_DAILY_TRIGGER_FN)}() RETURNS TRIGGER
      LANGUAGE plpgsql
      SET search_path = "${schema}", pg_temp
      AS $fn$
      BEGIN
        INSERT INTO product_view_daily (store_id, product_id, day, views)
        VALUES (NEW.store_id, NEW.product_id, NEW.viewed_on, 1)
        ON CONFLICT (store_id, product_id, day)
        DO UPDATE SET views = product_view_daily.views + 1;
        RETURN NULL;
      END $fn$;
    `);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_product_view_daily" ON ${t("product_views")}`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_product_view_daily"
      AFTER INSERT ON ${t("product_views")}
      FOR EACH ROW EXECUTE FUNCTION ${fn(VIEW_DAILY_TRIGGER_FN)}()
    `);

    // ── 3.5 notifications ────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${t("notifications")} (
        "id" bigserial NOT NULL,
        "user_id" uuid NOT NULL,
        "type" varchar(32) NOT NULL,
        "title" varchar(120) NOT NULL,
        "body" varchar(500) NOT NULL,
        "data" jsonb,
        "is_read" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notifications" PRIMARY KEY ("id"),
        CONSTRAINT "FK_notifications_user" FOREIGN KEY ("user_id")
          REFERENCES ${t("users")}("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_notif_user_unread" ON ${t("notifications")} ("user_id", "is_read", "created_at" DESC)`,
    );

    // ── 3.6 reviews: is_approved + tags ──────────────────────────────────
    await queryRunner.query(
      `ALTER TABLE ${t("reviews")} ADD COLUMN IF NOT EXISTS "is_approved" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE ${t("reviews")} ADD COLUMN IF NOT EXISTS "tags" text[]`,
    );

    // Trigger مزامنة متوسط التقييم وعدد التقييمات المعتمدة
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION ${fn(RATING_TRIGGER_FN)}() RETURNS TRIGGER
      LANGUAGE plpgsql
      SET search_path = "${schema}", pg_temp
      AS $fn$
      DECLARE sid uuid;
      BEGIN
        sid := COALESCE(NEW.store_id, OLD.store_id);
        UPDATE stores SET
          average_rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 2) FROM reviews
                                     WHERE store_id = sid AND is_approved), 0),
          ratings_count  = (SELECT COUNT(*) FROM reviews WHERE store_id = sid AND is_approved)
        WHERE id = sid;
        RETURN NULL;
      END $fn$;
    `);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_store_rating" ON ${t("reviews")}`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_store_rating"
      AFTER INSERT OR UPDATE OF rating, is_approved OR DELETE ON ${t("reviews")}
      FOR EACH ROW EXECUTE FUNCTION ${fn(RATING_TRIGGER_FN)}()
    `);

    // ── مزامنة أولية للعدّادات القائمة ──────────────────────────────────
    // (تُصحّح أي انحراف تاريخي: تعديلات سابقة على reviews لم تحدّث المتجر)
    await queryRunner.query(`
      UPDATE ${t("stores")} s SET
        average_rating = COALESCE(r.avg_rating, 0),
        ratings_count = COALESCE(r.cnt, 0)
      FROM (
        SELECT store_id,
               ROUND(AVG(rating)::numeric, 2) AS avg_rating,
               COUNT(*)::int AS cnt
        FROM ${t("reviews")}
        WHERE is_approved
        GROUP BY store_id
      ) r
      WHERE s.id = r.store_id
    `);
    await queryRunner.query(`
      UPDATE ${t("stores")} s SET followers_count = f.cnt
      FROM (
        SELECT store_id, COUNT(*)::int AS cnt
        FROM ${t("store_followers")}
        GROUP BY store_id
      ) f
      WHERE s.id = f.store_id
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = this.schemaOf(queryRunner);
    const t = (name: string) => `"${schema}"."${name}"`;

    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_store_rating" ON ${t("reviews")}`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "${schema}"."${RATING_TRIGGER_FN}"()`,
    );
    await queryRunner.query(
      `ALTER TABLE ${t("reviews")} DROP COLUMN IF EXISTS "tags"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${t("reviews")} DROP COLUMN IF EXISTS "is_approved"`,
    );

    await queryRunner.query(`DROP TABLE IF EXISTS ${t("notifications")}`);

    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_product_view_daily" ON ${t("product_views")}`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "${schema}"."${VIEW_DAILY_TRIGGER_FN}"()`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS ${t("product_view_daily")}`);
    await queryRunner.query(`DROP TABLE IF EXISTS ${t("product_views")}`);

    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_cleanup_product_favorites" ON ${t("products")}`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "${schema}"."${FAVORITE_CLEANUP_TRIGGER_FN}"()`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS ${t("favorites")}`);

    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_followers" ON ${t("store_followers")}`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "${schema}"."${FOLLOWERS_TRIGGER_FN}"()`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS ${t("store_followers")}`);
  }

  private schemaOf(queryRunner: QueryRunner): string {
    return (
      (queryRunner.connection.options as unknown as { schema?: string })
        .schema || "public"
    );
  }
}
