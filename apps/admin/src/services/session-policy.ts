/**
 * سياسة جلسة الإدارة في الواجهة — وحدة نقية بلا اعتماديات ليمكن اختبارها
 * مباشرةً عبر `node --test` (Node 22 + type stripping).
 *
 * تعكس القواعد المطبَّقة في `services/api.ts` و`context/AuthContext.tsx`:
 * - Access Token في الذاكرة فقط (لا localStorage/sessionStorage).
 * - تجديد استباقي قبل 30 ثانية من الانتهاء.
 * - 401 فقط يستدعي التجديد، و403 لا.
 * - تجديد واحد فقط متزامن (Single-Flight).
 * - التحقق الصارم من هوية المستخدم الإداري ونشاطه وصلاحياته عند كل فتح/استعادة.
 */

export const PROACTIVE_REFRESH_SKEW_MS = 30_000;

export interface TokenState {
  accessToken: string | null;
  expiresAt: number | null;
}

export function shouldRefreshProactively(
  state: TokenState,
  now: number = Date.now(),
  skewMs: number = PROACTIVE_REFRESH_SKEW_MS,
): boolean {
  if (!state.accessToken || state.expiresAt == null) return false;
  return state.expiresAt - now <= skewMs;
}

export type AuthFailureKind = "none" | "refresh" | "forbidden" | "fatal";

/**
 * تصنيف استجابة HTTP لطلب إدارة:
 * - 200/2xx: none
 * - 401: refresh (قابل للإصلاح عبر Refresh Cookie)
 * - 403: forbidden (لا تجديد — رفض صلاحيات)
 * - غير ذلك: fatal
 */
export function classifyStatus(status: number): AuthFailureKind {
  if (status >= 200 && status < 300) return "none";
  if (status === 401) return "refresh";
  if (status === 403) return "forbidden";
  return "fatal";
}

export const AUTH_ENDPOINTS = [
  "/admin/auth/login",
  "/admin/auth/refresh",
  "/admin/auth/logout",
];

export function isAuthEndpoint(path: string): boolean {
  return AUTH_ENDPOINTS.some((p) => path.startsWith(p));
}

export interface AdminPrincipalLike {
  id?: string | null;
  role?: string | null;
  isActive?: boolean | null;
  permissions?: string[] | null;
}

export function isAuthorizedAdminSession(
  user: AdminPrincipalLike | null | undefined,
): boolean {
  if (!user || !user.id) return false;
  if (user.isActive === false) return false;
  if (user.role !== "ADMIN" && user.role !== "MODERATOR") return false;
  return Array.isArray(user.permissions) && user.permissions.length > 0;
}

export function hasAdminPermission(
  user: AdminPrincipalLike | null | undefined,
  permission?: string,
): boolean {
  if (!isAuthorizedAdminSession(user)) return false;
  if (!permission) return true;
  if (user!.role === "ADMIN") return true;
  return Boolean(user!.permissions?.includes(permission));
}

/**
 * Single-Flight: دالة تُنشئ ملفّاً واحداً مشتركاً لأي طلبات تجديد متزامنة.
 * تعيد نفس النتيجة لكل المنتظرين ولا تبدأ أكثر من محاولة واحدة.
 */
export function createSingleFlight<T>(
  task: () => Promise<T>,
): () => Promise<T> {
  let inFlight: Promise<T> | null = null;
  return () => {
    if (inFlight) return inFlight;
    inFlight = task().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };
}

/** الحالات المعروضة في App.tsx أثناء استعادة الجلسة */
export type AuthPhase = "initializing" | "authenticated" | "unauthenticated";

export function resolvePhase(
  bootstrapFinished: boolean,
  hasUser: boolean,
): AuthPhase {
  if (!bootstrapFinished) return "initializing";
  return hasUser ? "authenticated" : "unauthenticated";
}
