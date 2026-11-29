import type { FastifyReply, FastifyRequest } from "fastify";

/**
 * نقل Refresh Token للوحة الإدارة عبر HttpOnly Cookie:
 * - HttpOnly: لا يمكن قراءته من JavaScript (حماية من XSS).
 * - Secure: لا يُرسَل إلا عبر HTTPS (يُخفَّض للتنمية المحلية فقط).
 * - SameSite=Strict: لا يُرسَل مع طلبات مواقع أخرى (حماية من CSRF).
 * - Path محدود بمسارات المصادقة فقط، فلا يُرسَل مع طلبات الإدارة العادية.
 */
export const ADMIN_REFRESH_COOKIE = "qatfa_admin_rt";
export const ADMIN_REFRESH_COOKIE_PATH = "/api/v1/admin/auth";

const COOKIE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

function isSecureRequest(request?: FastifyRequest): boolean {
  const forced = process.env.COOKIE_SECURE;
  if (forced === "true") return true;
  if (forced === "false") return false;
  if (process.env.NODE_ENV === "production") return true;
  return request?.protocol === "https";
}

export function buildAdminRefreshCookie(
  refreshToken: string,
  request?: FastifyRequest,
): string {
  const parts = [
    `${ADMIN_REFRESH_COOKIE}=${encodeURIComponent(refreshToken)}`,
    `Path=${ADMIN_REFRESH_COOKIE_PATH}`,
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${COOKIE_MAX_AGE_SECONDS}`,
  ];
  if (isSecureRequest(request)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildAdminRefreshCookieClear(request?: FastifyRequest): string {
  const parts = [
    `${ADMIN_REFRESH_COOKIE}=`,
    `Path=${ADMIN_REFRESH_COOKIE_PATH}`,
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
  ];
  if (isSecureRequest(request)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

/** قراءة كوكي دون أي اعتماد على مكتبات إضافية */
export function readAdminRefreshCookie(
  request?: FastifyRequest,
): string | undefined {
  const header = request?.headers?.cookie;
  if (!header || typeof header !== "string") return undefined;
  for (const rawPart of header.split(";")) {
    const part = rawPart.trim();
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    if (name !== ADMIN_REFRESH_COOKIE) continue;
    const value = part.slice(eq + 1).trim();
    if (!value) return undefined;
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function setAdminRefreshCookie(
  reply: FastifyReply | undefined,
  refreshToken: string,
  request?: FastifyRequest,
): void {
  reply?.header("Set-Cookie", buildAdminRefreshCookie(refreshToken, request));
}

export function clearAdminRefreshCookie(
  reply: FastifyReply | undefined,
  request?: FastifyRequest,
): void {
  reply?.header("Set-Cookie", buildAdminRefreshCookieClear(request));
}
