/**
 * ترحيل: إضافة اسم المستخدم وتجزئة كلمة المرور لجدول المستخدمين.
 *
 * ⚠️ سبب وجود هذا الملف:
 *   أُضيف سابقاً ملف `20261130-add-username-password-to-users.sql` (SQL خام)
 *   لكن TypeORM CLI لا يقرأ ملفات `.sql` من مجلد Migrations، ولذلك لم يكن
 *   يُنفَّذ أبداً. النتيجة أن الـ Entity يتوقع `username` و`password_hash`
 *   بينما الجدول الفعلي لا يحتويهما — ما يعطّل تسجيل الدخول.
 *
 * أثر هذا الترحيل مطابق للـ Entity:
 *   users.username      varchar(50)  NULL + UNIQUE
 *   users.password_hash varchar(255) NULL   (select: false في الـ Entity)
 *
 * آمن على البيانات القائمة: أعمدة جديدة Nullable فقط، ورسم فهرس فريد
 * على عمود فارغ في كل الصفوف الحالية لا يفشل.
 */
import { MigrationInterface, QueryRunner } from "typeorm";

export class AddUserCredentials1733100000000 implements MigrationInterface {
  name = "AddUserCredentials1733100000000";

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

    // يطابق @Column({ unique: true }) — اسم الفهرس الذي يولّده TypeORM.
    if (!indexNames.has("UQ_users_username")) {
      // قد يكون الفهرس القديم (المبني على LOWER) موجوداً من التنفيذ اليدوي؛
      // في هذه الحالة يكفي أنه يفرض التفرّد ولا نضيف ثانياً.
      if (!indexNames.has("UQ_users_username_lower")) {
        await queryRunner.query(
          `CREATE UNIQUE INDEX "UQ_users_username" ON "${schema}"."users" ("username")`,
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema =
      (queryRunner.connection.options as unknown as { schema?: string })
        .schema || "public";

    // إسقاط الأعمدة يحذف الفهارس التابعة لها تلقائياً.
    await queryRunner.query(
      `ALTER TABLE "${schema}"."users" DROP COLUMN IF EXISTS "password_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "${schema}"."users" DROP COLUMN IF EXISTS "username"`,
    );
  }
}
