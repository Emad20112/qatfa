import type { LogLevel } from "typeorm";

/** المستويات الوحيدة المسموحة عند تفعيل DB_LOGGING (لا تُسجّل قيم الاستعلامات). */
export const SAFE_SQL_LOG_LEVELS: LogLevel[] = ["error", "warn"];
