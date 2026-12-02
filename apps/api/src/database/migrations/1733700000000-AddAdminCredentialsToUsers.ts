/**
 * ترحيل: إضافة اسم المستخدم وتجزئة كلمة المرور لجدول المستخدمين (للوحة التحكم).
 *
 * - users.username      varchar(50)  NULL + فهرس فريد على LOWER(username)
 * - users.password_hash varchar(255) NULL (select: false في الـ Entity)
 */
import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAdminCredentialsToUsers1733700000000
  implements MigrationInterface
{
  name = "AddAdminCredentialsToUsers1733700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema =
      (queryRunner.connection.options as unknown as { schema?: string })
        .schema || "public";

    const columns: Array<{ column_name: string }> = await queryRunner.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'users'
          AND column_name IN ('username', 'password_hash')`,
      [schema],
    );
    const existing = new Set(columns.map((row) => row.column_name));

    if (!existing.has("username")) {
      await queryRunner.query(
        `ALTER TABLE "${schema}"."users" ADD COLUMN "username" varchar(50)`,
      );
    }
    if (!existing.has("password_hash")) {
      await queryRunner.query(
        `ALTER TABLE "${schema}"."users" ADD COLUMN "password_hash" varchar(255)`,
      );
    }

    const indexes: Array<{ indexname: string }> = await queryRunner.query(
      `SELECT indexname FROM pg_indexes
        WHERE schemaname = $1 AND tablename = 'users'`,
      [schema],
    );
    const indexNames = new Set(indexes.map((row) => row.indexname));

    if (!indexNames.has("UQ_users_username_lower")) {
      await queryRunner.query(
        `CREATE UNIQUE INDEX "UQ_users_username_lower" ON "${schema}"."users" (LOWER("username")) WHERE "username" IS NOT NULL`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema =
      (queryRunner.connection.options as unknown as { schema?: string })
        .schema || "public";

    await queryRunner.query(
      `DROP INDEX IF EXISTS "${schema}"."UQ_users_username_lower"`,
    );
    await queryRunner.query(
      `ALTER TABLE "${schema}"."users" DROP COLUMN IF EXISTS "password_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "${schema}"."users" DROP COLUMN IF EXISTS "username"`,
    );
  }
}
