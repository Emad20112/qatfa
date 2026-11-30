/**
 * تحديد مسار ملفات Migrations من نظام الملفات — مشترك بين التطبيق والـ CLI.
 */
import { existsSync, readdirSync } from "node:fs";
import * as path from "node:path";

/**
 * يدعم التشغيل من: apps/api، جذر الـ monorepo، أو dist/database.
 */
export function resolveMigrationsDir(): string {
  const candidates = [
    path.resolve(__dirname, "..", "migrations"), // dist/database/config → dist/database/migrations
    path.resolve(__dirname, "..", "..", "src", "database", "migrations"), // src/database/config
    path.resolve(process.cwd(), "src", "database", "migrations"), // cwd = apps/api
    path.resolve(process.cwd(), "apps", "api", "src", "database", "migrations"), // cwd = repo root
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

/** ملفات Migration المخصصة (TypeScript/JavaScript) — تُستثنى ملفات SQL المرجعية. */
export function resolveMigrationFiles(): string[] {
  const dir = resolveMigrationsDir();
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => /\.(ts|js)$/.test(file) && !file.endsWith(".d.ts"))
    .filter((file) => !file.endsWith(".spec.ts"))
    .sort()
    .map((file) => path.join(dir, file).replace(/\\/g, "/"));
}
