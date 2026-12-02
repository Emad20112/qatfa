import { MigrationInterface, QueryRunner } from "typeorm";

export class AddOffers1733600000000 implements MigrationInterface {
  name = "AddOffers1733600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = this.schemaOf(queryRunner);
    const t = (name: string) => `"${schema}"."${name}"`;
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${t("offers")} (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "store_id" uuid NOT NULL,
        "submitted_by" uuid NOT NULL,
        "target_type" varchar(24) NOT NULL,
        "product_id" uuid,
        "new_product_data" jsonb,
        "created_product_id" uuid,
        "offer_type" varchar(10) NOT NULL,
        "offer_text" varchar(500) NOT NULL,
        "original_price" numeric(12,2) NOT NULL,
        "offer_price" numeric(12,2) NOT NULL,
        "currency" varchar(20) NOT NULL,
        "price_unit" varchar(50) NOT NULL,
        "images" text[] NOT NULL DEFAULT '{}',
        "status" varchar(12) NOT NULL DEFAULT 'PENDING',
        "reviewed_by" uuid,
        "reviewed_at" timestamptz,
        "admin_notes" varchar(500),
        "starts_at" timestamptz,
        "expires_at" timestamptz,
        "submitted_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_offers" PRIMARY KEY ("id"),
        CONSTRAINT "ck_offers_target_type" CHECK ("target_type" IN ('EXISTING_PRODUCT','NEW_PRODUCT')),
        CONSTRAINT "ck_offers_type" CHECK ("offer_type" IN ('VIP','STANDARD')),
        CONSTRAINT "ck_offers_status" CHECK ("status" IN ('PENDING','APPROVED','REJECTED','CANCELLED','EXPIRED')),
        CONSTRAINT "ck_offers_prices" CHECK ("offer_price" > 0 AND "original_price" > 0),
        CONSTRAINT "ck_offers_discount" CHECK ("offer_price" < "original_price"),
        CONSTRAINT "ck_offers_target_reference" CHECK (("target_type" = 'EXISTING_PRODUCT' AND "new_product_data" IS NULL) OR ("target_type" = 'NEW_PRODUCT' AND "product_id" IS NULL AND "new_product_data" IS NOT NULL)),
        CONSTRAINT "FK_offers_store" FOREIGN KEY ("store_id") REFERENCES ${t("stores")}("id") ON DELETE CASCADE,
        CONSTRAINT "FK_offers_submitter" FOREIGN KEY ("submitted_by") REFERENCES ${t("users")}("id") ON DELETE CASCADE,
        CONSTRAINT "FK_offers_product" FOREIGN KEY ("product_id") REFERENCES ${t("products")}("id") ON DELETE SET NULL,
        CONSTRAINT "FK_offers_created_product" FOREIGN KEY ("created_product_id") REFERENCES ${t("products")}("id") ON DELETE SET NULL,
        CONSTRAINT "FK_offers_reviewer" FOREIGN KEY ("reviewed_by") REFERENCES ${t("users")}("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_offers_store_submitted" ON ${t("offers")} ("store_id", "submitted_at" DESC)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_offers_status_submitted" ON ${t("offers")} ("status", "submitted_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_offers_type_expiry" ON ${t("offers")} ("offer_type", "status", "expires_at")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_offers_pending_product" ON ${t("offers")} ("product_id") WHERE "product_id" IS NOT NULL AND "status" = 'PENDING'`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_offers_pending_store_new_product" ON ${t("offers")} ("store_id", "target_type") WHERE "target_type" = 'NEW_PRODUCT' AND "status" = 'PENDING'`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_offers_approved_product" ON ${t("offers")} ("product_id") WHERE "product_id" IS NOT NULL AND "status" = 'APPROVED' AND "expires_at" IS NULL`);

    await queryRunner.query(`ALTER TABLE ${t("booking_requests")} ADD COLUMN IF NOT EXISTS "offer_id" uuid`);
    await queryRunner.query(`
      DO $migration$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'FK_booking_requests_offer'
            AND conrelid = '${schema}.booking_requests'::regclass
        ) THEN
          ALTER TABLE ${t("booking_requests")}
            ADD CONSTRAINT "FK_booking_requests_offer"
            FOREIGN KEY ("offer_id") REFERENCES ${t("offers")}("id") ON DELETE SET NULL;
        END IF;
      END
      $migration$;
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_br_offer" ON ${t("booking_requests")} ("offer_id") WHERE "offer_id" IS NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = this.schemaOf(queryRunner);
    await queryRunner.query(`ALTER TABLE IF EXISTS "${schema}"."booking_requests" DROP CONSTRAINT IF EXISTS "FK_booking_requests_offer"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "${schema}"."idx_br_offer"`);
    await queryRunner.query(`ALTER TABLE IF EXISTS "${schema}"."booking_requests" DROP COLUMN IF EXISTS "offer_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "${schema}"."offers"`);
  }

  private schemaOf(queryRunner: QueryRunner): string {
    return (queryRunner.connection.options as { schema?: string }).schema || "public";
  }
}