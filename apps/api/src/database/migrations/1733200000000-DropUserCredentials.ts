/**
 * ترحيل: حذف اسم المستخدم وتجزئة كلمة المرور من جدول المستخدمين.
 *
 * سبب التغيير:
 *   المصادقة في المنصة تعتمد حصراً على رقم الهاتف + رمز OTP،
 *   ولا يوجد مسار تسجيل دخول باسم مستخدم أو كلمة مرور.
 *   لذلك أُزيلت الحقول من الـ Entity وواجهات الـ API والتطبيق،
 *   ويجب إزالتها من قاعدة البيانات أيضاً.
 *
 * البيانات المتبقية في `users`: الاسم الكامل + رقم الهاتف فقط.
 *
 * تنبيه: هذا الترحيل يُفقد محتوى العمودين. على قاعدة تحتوي بيانات
 * حقيقية يجب أخذ نسخة احتياطية أولاً (انظر docs/database/REPORT).
 *
 * down(): يُعيد إنشاء العمودين فارغين (بدون قيم سابقة — لا يمكن استرجاعها).
 */
import { MigrationInterface, QueryRunner } from "typeorm";

export class DropUserCredentials1733200000000 implements MigrationInterface {
  name = "DropUserCredentials1733200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema =
      (queryRunner.connection.options as unknown as { schema?: string })
        .schema || "public";

    // الفهارس التابعة تُحذف تلقائياً مع الأعمدة، لكن نُسمّيها صراحةً
    // لتفادي بقاء فهرس قديم مبني على دالة LOWER(username).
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

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema =
      (queryRunner.connection.options as unknown as { schema?: string })
        .schema || "public";

    await queryRunner.query(
      `ALTER TABLE "${schema}"."users" ADD COLUMN IF NOT EXISTS "username" varchar(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "${schema}"."users" ADD COLUMN IF NOT EXISTS "password_hash" varchar(255)`,
    );
  }
}
