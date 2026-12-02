import { AppUpdateType, Currency, StockStatus, UserRole } from "@qatfa/shared-types";
import {
  classifyStatus,
  isAuthEndpoint,
  PROACTIVE_REFRESH_SKEW_MS,
} from "./session-policy";

let inMemoryToken: string | null = null;
let inMemoryTokenExpiresAt: number | null = null;

export function getTokenExpiresAt(): number | null {
  return inMemoryTokenExpiresAt;
}

/**
 * يحدد ما إذا كان يلزم تجديد مسبق قبل إرسال الطلب. رمز بلا موعد لا يُجدد
 * استباقياً (السيرفر يرده بـ 401 ويُعالج تلقائياً).
 */
export function shouldRefreshProactively(
  now: number = Date.now(),
  skewMs = PROACTIVE_REFRESH_SKEW_MS,
): boolean {
  if (!inMemoryToken || inMemoryTokenExpiresAt == null) return false;
  return inMemoryTokenExpiresAt - now <= skewMs;
}

function rememberToken(payload: any): void {
  const data = payload?.data ?? payload;
  inMemoryToken = (data?.accessToken as string | undefined) ?? null;
  const expiresIn = Number(data?.accessTokenExpiresIn);
  inMemoryTokenExpiresAt =
    Number.isFinite(expiresIn) && expiresIn > 0
      ? Date.now() + expiresIn * 1000
      : null;
}

/**
 * مستمع لإنهاء الجلسة (401 غير قابل للإصلاح): يضبطه AuthProvider
 * ليُسقط حالة المستخدم ويعيد عرض شاشة تسجيل الدخول.
 */
type SessionExpiredHandler = () => void;
let onSessionExpired: SessionExpiredHandler | null = null;

export function setSessionExpiredHandler(handler: SessionExpiredHandler | null) {
  onSessionExpired = handler;
}

export function setApiToken(token: string | null) {
  inMemoryToken = token;
  if (!token) inMemoryTokenExpiresAt = null;
}

export function getApiToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * تحديد عنوان الخادم الأساسي (Base API URL) مع دعم متغيرات البيئة في الإنتاج
 */
export function getApiBaseUrl(): string {
  const envUrl = (import.meta as any).env?.VITE_API_BASE_URL as string | undefined;
  if (envUrl && envUrl.trim().length > 0) {
    const trimmed = envUrl.trim();
    return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
  }
  return "/api/v1";
}

const AUTH_PATHS_FALLBACK = ["/admin/auth/login", "/admin/auth/claim", "/admin/auth/refresh", "/admin/auth/logout"];

function isAuthPath(path: string): boolean {
  return isAuthEndpoint(path) || AUTH_PATHS_FALLBACK.some((p) => path.startsWith(p));
}

function readPayload(response: Response): Promise<any> {
  return response.json().catch(() => ({}));
}

/**
 * تجديد جلسة الإدارة عبر Refresh Token المخزّن في HttpOnly Cookie.
 * لا يُرسَل/يُقرأ أي Refresh Token من JavaScript إطلاقاً.
 * Single-Flight: كل الطلبات المتزامنة تشترك في نفس الطلب.
 */
let refreshInFlight: Promise<boolean> | null = null;

export function refreshAdminSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${getApiBaseUrl()}/admin/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      const payload = await readPayload(response);
      if (!response.ok || payload?.success === false) {
        inMemoryToken = null;
        return false;
      }
      const data = payload?.data ?? payload;
      if (!data?.accessToken) {
        inMemoryToken = null;
        return false;
      }
      rememberToken(payload);
      return true;
    } catch {
      // خطأ شبكة: لا نمسح الرمز؛ قد تنجح المحاولة لاحقاً
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/**
 * إبطال جلسة الإدارة على الخادم + إسقاط الرمز من الذاكرة.
 * يعمل حتى لو فشلت الشبكة (المتصفح سيحذف الكوكي عند انتهاء صلاحيتها فقط).
 */
export async function logoutAdminSession(): Promise<void> {
  try {
    await fetch(`${getApiBaseUrl()}/admin/auth/logout`, {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // لا يمكن إثبات الإبطال البعيد؛ نُسقط الحالة محلياً على أي حال
  } finally {
    inMemoryToken = null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  { retryOnUnauthorized = true }: { retryOnUnauthorized?: boolean } = {},
): Promise<T> {
  if (shouldRefreshProactively() && !isAuthPath(path)) {
    await refreshAdminSession();
  }

  const headers: Record<string, string> = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (inMemoryToken) {
    headers["Authorization"] = `Bearer ${inMemoryToken}`;
  }

  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${baseUrl}${normalizedPath}`, {
    ...options,
    headers,
    credentials: "include",
  });

  const payload = await readPayload(response);

  // 401 (غير مصادق) -> محاولة تجديد واحدة. 403 (ممنوع) لا تجلب تجديداً.
  if (
    classifyStatus(response.status) === "refresh" &&
    retryOnUnauthorized &&
    !isAuthPath(path)
  ) {
    const refreshed = await refreshAdminSession();
    if (refreshed) {
      return apiFetch<T>(path, options, { retryOnUnauthorized: false });
    }
    onSessionExpired?.();
  }

  if (!response.ok || payload?.success === false) {
    const errorMsg =
      payload?.message ||
      (typeof payload?.error === "string"
        ? payload.error
        : payload?.error?.code) ||
      "تعذر إتمام الطلب، يرجى المحاولة مرة أخرى";
    throw new ApiError(response.status, errorMsg);
  }

  return (payload?.data !== undefined ? payload.data : payload) as T;
}

export interface AuthStatusResponse {
  isClaimed: boolean;
  hasEnvPasscode: boolean;
  adminProfile: {
    fullName: string;
    roleLabel: string;
    avatarUrl: string;
  };
}

export interface AdminUserSession {
  id: string;
  fullName: string;
  role: UserRole;
  roleLabel: string;
  avatarUrl: string;
}

export interface AdminLoginResponse {
  token: string;
  accessToken?: string;
  accessTokenExpiresIn?: number;
  user: AdminUserSession;
}

export interface VerificationItem {
  id: string;
  requestNumber: string;
  entityName: string;
  locationLabel: string;
  governorate: string;
  district: string;
  requestType: "توثيق تاجر" | "توثيق سوق";
  status: "PENDING_AMBER" | "PENDING_BLUE" | "APPROVED" | "REJECTED";
  submittedDate: string;
  relativeTime: string;
  thumbnail: string;
  ownerName: string;
  phoneNumber: string;
  stallNumber: string;
  documents: string[];
  notes: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface VerificationsResponse {
  data: VerificationItem[];
  summary: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    exactTotal: number;
  };
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface AdminReportItem {
  id: string;
  title: string;
  reporterName: string;
  reporterPhone: string;
  targetType: "PRODUCT" | "STORE" | "SYSTEM";
  targetName: string;
  targetId?: string;
  reason: string;
  uniqueReporters: number;
  status: "OPEN" | "IN_PROGRESS" | "CLOSED";
  relativeTime: string;
  createdAt: string;
  notes: string;
  actionTaken?: string;
}

export interface DashboardResponse {
  kpis: {
    totalUsers: number;
    totalUsersTrend: number;
    pendingRequests: number;
    pendingRequestsTrend: number;
    verifiedSellers: number;
    verifiedSellersTrend: number;
    totalBookings: number;
    totalBookingsTrend: number;
  };
  sidebarBadgeCount: number;
  notificationCount: number;
  analyticsSeries: Array<{ label: string; value: number }>;
  peakValue: number;
  requestBreakdown: {
    total: number;
    approved: number;
    rejected: number;
    pending: number;
  };
  activeMarketsCount: number;
  marketPins: Array<{
    id: number;
    name: string;
    x: number;
    y: number;
    storesCount: number;
  }>;
  quickStats: {
    registeredSellers: number;
    activeUsers: number;
    monthlyBookings: number;
    reportsAndIssues: number;
    activeProducts: number;
  };
  recentVerifications: VerificationItem[];
  recentReports: AdminReportItem[];
}

export interface AdminOfferRow {
  id: string;
  targetType: "EXISTING_PRODUCT" | "NEW_PRODUCT";
  productId: string | null;
  createdProductId: string | null;
  offerType: "VIP" | "STANDARD";
  offerText: string;
  originalPrice: number;
  offerPrice: number;
  currency: string;
  priceUnit: string;
  images: string[];
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "EXPIRED";
  adminNotes: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  submittedAt: string;
  newProduct: Record<string, any> | null;
  productTitle: string | null;
  product: Record<string, any> | null;
  storeName: string | null;
  storeSlug: string | null;
  marketName: string | null;
  stallNumber: string | null;
  storeIsOpenNow: boolean | null;
  sellerName: string | null;
  sellerPhone: string | null;
}

export interface AdminOffersResponse {
  data: AdminOfferRow[];
  summary: Record<string, number>;
}

export interface AdminProductRow {
  id: string;
  title: string;
  qatType: string;
  qualityGrade: string;
  price: number;
  currency: string;
  priceUnit: string;
  stockStatus: StockStatus;
  isActive: boolean;
  images: string[];
  storeId: string;
  storeName: string | null;
  marketName: string | null;
  createdAt: string;
  offerState: {
    id: string;
    status: AdminOfferRow["status"];
    offerType: AdminOfferRow["offerType"];
    expiresAt: string | null;
  } | null;
}

export const adminApi = {
  getAuthStatus: () => apiFetch<AuthStatusResponse>("/admin/auth/status"),
  /** جلسة الإدارة الحالية من الخادم (تتضمن Access Token جديداً عند التجديد) */
  getAdminMe: () =>
    apiFetch<{ user: AdminUserSession; accessToken?: string }>("/admin/auth/me"),
  /** تسجيل الخروج على الخادم + مسح الكوكي (Idempotent) */
  logoutAdmin: () => logoutAdminSession(),
  claimAdmin: (password: string) =>
    apiFetch<AdminLoginResponse>("/admin/auth/claim", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  loginAdmin: (password: string) =>
    apiFetch<AdminLoginResponse>("/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  getDashboard: (range = "week") =>
    apiFetch<DashboardResponse>(`/admin/dashboard?range=${encodeURIComponent(range)}`),
  getVerifications: (params: Record<string, string | number>) => {
    const qs = new URLSearchParams(
      Object.entries(params).map(([k, v]) => [k, String(v)]),
    ).toString();
    return apiFetch<VerificationsResponse>(`/admin/verifications?${qs}`);
  },
  updateVerification: (
    id: string,
    payload: {
      action: "APPROVE" | "REJECT" | "RE_REVIEW" | "REQUEST_INFO";
      notes?: string;
    },
  ) =>
    apiFetch<VerificationItem>(`/admin/verifications/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getUsers: (params: { search?: string; role?: string; status?: string }) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v)) as Array<[string, string]>,
    ).toString();
    return apiFetch<any[]>(`/admin/users?${qs}`);
  },
  updateUser: (
    id: string,
    payload: { isActive?: boolean; role?: UserRole; fullName?: string },
  ) =>
    apiFetch<any>(`/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getSellers: (params: { search?: string; verified?: string }) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v)) as Array<[string, string]>,
    ).toString();
    return apiFetch<any[]>(`/admin/sellers?${qs}`);
  },
  updateSeller: (
    id: string,
    payload: {
      isVerifiedBadge?: boolean;
      isOpenNow?: boolean;
      stallNumber?: string;
      stallLandmark?: string;
    },
  ) =>
    apiFetch<any>(`/admin/sellers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getGeoOverview: () => apiFetch<any[]>("/admin/geo"),
  createGovernorate: (payload: {
    nameAr: string;
    nameEn?: string;
    defaultCurrency: Currency;
  }) =>
    apiFetch<any[]>("/admin/geo/governorates", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createMarket: (payload: {
    districtId: number;
    nameAr: string;
    nameEn?: string;
    centerLatitude?: number;
    centerLongitude?: number;
  }) =>
    apiFetch<any[]>("/admin/geo/markets", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  toggleMarket: (id: number, isActive: boolean) =>
    apiFetch<any[]>(`/admin/geo/markets/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    }),
  getBookings: (params: { search?: string; status?: string }) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v)) as Array<[string, string]>,
    ).toString();
    return apiFetch<any[]>(`/admin/bookings?${qs}`);
  },
  getOffers: (params: { status?: string } = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v)) as Array<[string, string]>,
    ).toString();
    return apiFetch<AdminOffersResponse>(`/admin/offers${qs ? `?${qs}` : ""}`);
  },
  approveOffer: (id: string, notes?: string) =>
    apiFetch<AdminOfferRow>(`/admin/offers/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ notes }),
    }),
  rejectOffer: (id: string, notes: string) =>
    apiFetch<AdminOfferRow>(`/admin/offers/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ notes }),
    }),
  getAdminProducts: (params: { search?: string } = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v)) as Array<[string, string]>,
    ).toString();
    return apiFetch<AdminProductRow[]>(`/products/admin/list${qs ? `?${qs}` : ""}`);
  },
  updateBooking: (
    id: string,
    payload: {
      bookingStatus?: "CONFIRMED" | "PENDING" | "COMPLETED" | "CANCELLED";
      stockStatus?: StockStatus;
    },
  ) =>
    apiFetch<any>(`/admin/bookings/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getReports: (params: { search?: string; status?: string }) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v)) as Array<[string, string]>,
    ).toString();
    return apiFetch<AdminReportItem[]>(`/admin/reports?${qs}`);
  },
  moderateReport: (
    id: string,
    payload: {
      action:
        | "START_REVIEW"
        | "HIDE_OFFER"
        | "WARN_SELLER"
        | "BAN_SELLER"
        | "DISMISS"
        | "RESOLVE";
      notes?: string;
    },
  ) =>
    apiFetch<AdminReportItem>(`/admin/reports/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getAnalytics: (range = "week") =>
    apiFetch<any>(`/admin/analytics?range=${encodeURIComponent(range)}`),
  getSettings: () => apiFetch<any>("/admin/settings"),
  updateSettings: (payload: {
    latestVersion?: string;
    latestBuildNumber?: number;
    minSupportedVersion?: string;
    minSupportedBuildNumber?: number;
    updateType?: AppUpdateType;
    downloadUrl?: string;
    telegramChannelUrl?: string;
    releaseNotes?: string;
  }) =>
    apiFetch<any>("/admin/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  sendBroadcast: (payload: {
    title: string;
    body: string;
    audience: "ALL" | "CUSTOMERS" | "SELLERS" | "GOVERNORATE";
    deepLink?: string;
  }) =>
    apiFetch<any>("/admin/notifications/broadcast", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAuditLogs: (params: { search?: string; badge?: string }) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v)) as Array<[string, string]>,
    ).toString();
    return apiFetch<any[]>(`/admin/audit-logs?${qs}`);
  },
  getSupportTickets: (params: { search?: string; status?: string }) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v)) as Array<[string, string]>,
    ).toString();
    return apiFetch<any[]>(`/admin/support?${qs}`);
  },
  updateSupportTicket: (
    id: string,
    payload: { status?: "OPEN" | "IN_PROGRESS" | "RESOLVED"; reply?: string },
  ) =>
    apiFetch<any>(`/admin/support/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getOtpLogs: () => apiFetch<OtpLogRecord[]>("/admin/otp-logs"),
};

export interface OtpLogRecord {
  id: string;
  phoneNumber: string;
  fullName?: string;
  code: string;
  createdAt: string;
  expiresAt: string;
  isUsed: boolean;
  status: "ACTIVE" | "EXPIRED" | "USED";
}
