/**
 * ترحيل بذر مستخدم لوحة التحكم (emad) بتجزئة scrypt مشفرة.
 */
import { randomBytes, scryptSync } from "crypto";
import { MigrationInterface, QueryRunner } from "typeorm";

const DEFAULT_SCRYPT_HASH =
  "58d5090c51dc5ed240b0022e50d03466:7ce15e8fa78a35badf5cd6e9f7c59a9cd735c5538126d67f192b403ea2353fe9db7ecbfcce4278c75375358bbb29439e7ee738d8ab2bcb669353c63d36d82f15";

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export class SeedAdminEmad1733800000000 implements MigrationInterface {
  name = "SeedAdminEmad1733800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema =
      (queryRunner.connection.options as unknown as { schema?: string })
        .schema || "public";
    const usersTable = `"${schema}"."users"`;

    const username = "emad";
    const envPassword = process.env.ADMIN_SEED_PASSWORD?.trim();
    const passwordHash = envPassword
      ? hashPassword(envPassword)
      : DEFAULT_SCRYPT_HASH;

    const existingByUsername: Array<{ id: string }> = await queryRunner.query(
      `SELECT "id" FROM ${usersTable} WHERE LOWER("username") = LOWER($1) LIMIT 1`,
      [username],
    );

    if (existingByUsername.length > 0) {
      await queryRunner.query(
        `UPDATE ${usersTable}
            SET "username" = $1,
                "password_hash" = $2,
                "full_name" = $3,
                "role" = 'ADMIN',
                "is_active" = true,
                "updated_at" = NOW()
          WHERE "id" = $4`,
        [username, passwordHash, "emad", existingByUsername[0].id],
      );
      return;
    }

    const candidatePhones = ["+967770000099", "+967770000098", "+967770000001"];
    let chosenPhone: string | null = null;
    for (const phone of candidatePhones) {
      const rows: Array<{ id: string }> = await queryRunner.query(
        `SELECT "id" FROM ${usersTable} WHERE "phone_number" = $1 LIMIT 1`,
        [phone],
      );
      if (rows.length === 0) {
        chosenPhone = phone;
        break;
      }
    }

    if (!chosenPhone) {
      chosenPhone = `+96777${String(Date.now()).slice(-7)}`;
    }

    await queryRunner.query(
      `INSERT INTO ${usersTable}
        ("phone_number", "full_name", "username", "password_hash", "role", "governorate_id", "is_active", "token_version")
       VALUES ($1, $2, $3, $4, 'ADMIN', 1, true, 0)`,
      [chosenPhone, "emad", username, passwordHash],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema =
      (queryRunner.connection.options as unknown as { schema?: string })
        .schema || "public";
    await queryRunner.query(
      `DELETE FROM "${schema}"."users" WHERE LOWER("username") = 'emad'`,
    );
  }
}
