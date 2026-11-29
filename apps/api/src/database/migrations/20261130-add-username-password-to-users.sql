-- إضافة حقلي اسم المستخدم وتجزئة كلمة المرور لجدول المستخدمين
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "username" varchar(50),
  ADD COLUMN IF NOT EXISTS "password_hash" varchar(255);

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_users_username_lower"
  ON "users" (LOWER("username"))
  WHERE "username" IS NOT NULL;
