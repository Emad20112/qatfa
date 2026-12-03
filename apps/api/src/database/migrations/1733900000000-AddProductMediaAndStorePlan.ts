import { MigrationInterface, QueryRunner } from "typeorm";

export class AddProductMediaAndStorePlan1733900000000
  implements MigrationInterface
{
  name = "AddProductMediaAndStorePlan1733900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = this.schemaOf(queryRunner);
    const t = (name: string) => `"${schema}"."${name}"`;

    await queryRunner.query(
      `ALTER TABLE ${t("stores")} ADD COLUMN IF NOT EXISTS "subscription_plan" varchar(16) NOT NULL DEFAULT 'FREE'`,
    );
    await queryRunner.query(`
      DO $migration$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'ck_stores_subscription_plan'
            AND conrelid = '${schema}.stores'::regclass
        ) THEN
          ALTER TABLE ${t("stores")}
            ADD CONSTRAINT "ck_stores_subscription_plan"
            CHECK ("subscription_plan" IN ('FREE','PAID'));
        END IF;
      END
      $migration$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${t("product_media")} (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "product_id" uuid NOT NULL,
        "store_id" uuid NOT NULL,
        "media_type" varchar(16) NOT NULL DEFAULT 'VIDEO',
        "storage_key" varchar(500) NOT NULL,
        "thumbnail_key" varchar(500),
        "duration_ms" int,
        "max_duration_seconds" int NOT NULL,
        "max_file_size_bytes" int NOT NULL,
        "size_bytes" int,
        "mime_type" varchar(100) NOT NULL DEFAULT 'video/mp4',
        "width" int,
        "height" int,
        "status" varchar(24) NOT NULL DEFAULT 'PENDING_UPLOAD',
        "failure_reason" varchar(500),
        "expires_at" timestamptz NOT NULL,
        "completed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_media" PRIMARY KEY ("id"),
        CONSTRAINT "ck_product_media_type" CHECK ("media_type" IN ('VIDEO')),
        CONSTRAINT "ck_product_media_status" CHECK ("status" IN ('PENDING_UPLOAD','UPLOADED','VALIDATING','READY','FAILED')),
        CONSTRAINT "ck_product_media_limits" CHECK ("max_duration_seconds" > 0 AND "max_file_size_bytes" > 0),
        CONSTRAINT "FK_product_media_product" FOREIGN KEY ("product_id") REFERENCES ${t("products")}("id") ON DELETE CASCADE,
        CONSTRAINT "FK_product_media_store" FOREIGN KEY ("store_id") REFERENCES ${t("stores")}("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_product_media_product_status" ON ${t("product_media")} ("product_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_product_media_status_expires" ON ${t("product_media")} ("status", "expires_at")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_media_ready_video" ON ${t("product_media")} ("product_id") WHERE "media_type" = 'VIDEO' AND "status" = 'READY'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = this.schemaOf(queryRunner);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "${schema}"."uq_product_media_ready_video"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "${schema}"."idx_product_media_status_expires"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "${schema}"."idx_product_media_product_status"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "${schema}"."product_media"`);
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "${schema}"."stores" DROP CONSTRAINT IF EXISTS "ck_stores_subscription_plan"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "${schema}"."stores" DROP COLUMN IF EXISTS "subscription_plan"`,
    );
  }

  private schemaOf(queryRunner: QueryRunner): string {
    const opts = queryRunner.connection.options as { schema?: string };
    return opts.schema || "public";
  }
}
