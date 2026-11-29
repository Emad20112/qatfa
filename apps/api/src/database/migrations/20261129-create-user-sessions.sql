-- Migration اختياري (Opt-in): جداول إدارة الجلسات للمرحلة الثانية.
-- ملاحظة: هذا المشروع يستخدم TypeORM synchronize حسب DB_SYNC، لذا التطبيق
-- يُنشئ الجداول تلقائياً في بيئات التطوير. نفّذ هذا الملف يدوياً (أو عبر
-- tool مهاجراتك) في بيئات الإنتاج التي تعتمد DB_SYNC=false.
--
-- التطبيق آمن للترقية: الجداول الجديدة لا تُغيّر أي بيانات قائمة.

CREATE TABLE IF NOT EXISTS "user_sessions" (
  "id"                   uuid PRIMARY KEY,
  "user_id"              uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "platform"             varchar(16)  NOT NULL DEFAULT 'mobile',
  "scope"                varchar(32)  NOT NULL DEFAULT 'user',
  "device_id"            varchar(128),
  "device_name"          varchar(128),
  "refresh_token_hash"   varchar(64)  NOT NULL,
  "previous_token_hash"  varchar(64),
  "token_family_id"      uuid         NOT NULL,
  "family_version"       int          NOT NULL DEFAULT 1,
  "ip_hash"              varchar(64),
  "user_agent"           varchar(300),
  "created_at"           timestamptz  NOT NULL DEFAULT now(),
  "last_used_at"         timestamptz,
  "rotated_at"           timestamptz,
  "idle_expires_at"      timestamptz  NOT NULL,
  "absolute_expires_at"  timestamptz  NOT NULL,
  "revoked_at"           timestamptz,
  "revoke_reason"        varchar(40),
  "compromised_at"       timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_user_sessions_token_hash"
  ON "user_sessions" ("refresh_token_hash");

CREATE INDEX IF NOT EXISTS "idx_user_sessions_user_revoked"
  ON "user_sessions" ("user_id", "revoked_at");

CREATE INDEX IF NOT EXISTS "idx_user_sessions_expires"
  ON "user_sessions" ("absolute_expires_at");

-- نسخة الرمز: تسمح بإبطال فوري لكل Access Tokens القائمة عند تعطيل الحساب
-- أو تغيير الدور الحساس أو إعادة ضبط كلمة المرور.
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "token_version" int NOT NULL DEFAULT 0;
