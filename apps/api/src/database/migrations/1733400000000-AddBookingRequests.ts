/**
 * Migration: جدول طلبات الحجز (booking_requests) — بلا كمية، بلا دفع، بلا خصم مخزون.
 *
 * المرحلة 2 / 3.3 من docs/ROADMAP_FOLLOW_BOOKING_INTERACTIONS.md
 *
 * ضوابط السلامة:
 *  - snapshot للمنتج (title/qatType/qualityGrade/priceUnit/agreedPrice) حتى يبقى
 *    الطلب مفهوماً بعد تغيّر المنتج أو حذفه.
 *  - product_id ON DELETE SET NULL: حذف المنتج لا يحذف الطلب.
 *  - status CHECK محصور في SENT/SEEN/EXPIRED/WITHDRAWN.
 *  - uq_br_recent يمنع طلبين مفتوحين لنفس المشتري/المنتج في نفس اليوم (حزام ثانٍ
 *    بجانب Idempotency-Key في Redis).
 */
import { MigrationInterface, QueryRunner } from "typeorm";

export class AddBookingRequests1733400000000 implements MigrationInterface {
  name = "AddBookingRequests1733400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = this.schemaOf(queryRunner);
    const t = (name: string) => `"${schema}"."${name}"`;

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${t("booking_requests")} (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "reference_code" varchar(24) NOT NULL,
        "buyer_id" uuid NOT NULL,
        "store_id" uuid NOT NULL,
        "product_id" uuid,
        "product_title" varchar(150) NOT NULL,
        "qat_type" varchar(60) NOT NULL,
        "quality_grade" varchar(50) NOT NULL,
        "price_unit" varchar(50) NOT NULL,
        "agreed_price" numeric(12,2) NOT NULL,
        "currency" varchar(20),
        "note" varchar(300),
        "contact_pref" varchar(10) NOT NULL DEFAULT 'APP',
        "status" varchar(12) NOT NULL DEFAULT 'SENT',
        "seen_at" timestamptz,
        "expires_at" timestamptz NOT NULL DEFAULT now() + interval '14 days',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_booking_requests" PRIMARY KEY ("id"),
        CONSTRAINT "uq_br_reference_code" UNIQUE ("reference_code"),
        CONSTRAINT "ck_br_contact_pref" CHECK ("contact_pref" IN ('APP','WHATSAPP','SMS')),
        CONSTRAINT "ck_br_status" CHECK ("status" IN ('SENT','SEEN','EXPIRED','WITHDRAWN')),
        CONSTRAINT "ck_br_agreed_price" CHECK ("agreed_price" >= 0),
        CONSTRAINT "FK_booking_requests_buyer" FOREIGN KEY ("buyer_id")
          REFERENCES ${t("users")}("id") ON DELETE CASCADE,
        CONSTRAINT "FK_booking_requests_store" FOREIGN KEY ("store_id")
          REFERENCES ${t("stores")}("id") ON DELETE CASCADE,
        CONSTRAINT "FK_booking_requests_product" FOREIGN KEY ("product_id")
          REFERENCES ${t("products")}("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_br_buyer" ON ${t("booking_requests")} ("buyer_id", "created_at" DESC)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_br_store" ON ${t("booking_requests")} ("store_id", "status", "created_at" DESC)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_br_expiry" ON ${t("booking_requests")} ("expires_at") WHERE "status" IN ('SENT','SEEN')`,
    );

    // منع طلبين مفتوحين متطابقين لنفس المشتري/المنتج في نفس اليوم.
    // ملاحظة: date_trunc ليس IMMUTABLE، لذلك نستخدم تعبيراً ثابتاً لليوم
    // (created_at::date مع timezone ثابت) حتى يقبله PostgreSQL في فهرس فريد.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION "${schema}"."qatfa_booking_day"(ts timestamptz)
      RETURNS date
      LANGUAGE sql
      IMMUTABLE
      PARALLEL SAFE
      AS $fn$
        SELECT ((ts AT TIME ZONE 'Asia/Aden'))::date
      $fn$;
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_br_recent"
      ON ${t("booking_requests")} (
        "buyer_id",
        "product_id",
        "${schema}"."qatfa_booking_day"("created_at")
      )
      WHERE "status" IN ('SENT','SEEN') AND "product_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = this.schemaOf(queryRunner);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "${schema}"."booking_requests"`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "${schema}"."qatfa_booking_day"(timestamptz)`,
    );
  }

  private schemaOf(queryRunner: QueryRunner): string {
    return (
      (queryRunner.connection.options as unknown as { schema?: string })
        .schema || "public"
    );
  }
}
