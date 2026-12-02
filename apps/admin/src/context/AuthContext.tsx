import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  adminApi,
  AdminUserSession,
  getApiToken,
  logoutAdminSession,
  refreshAdminSession,
  setApiToken,
  setSessionExpiredHandler,
} from "../services/api";
import {
  hasAdminPermission,
  isAuthorizedAdminSession,
} from "../services/session-policy";

export type AuthPhase = "initializing" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: AdminUserSession | null;
  token: string | null;
  phase: AuthPhase;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  verifySession: () => Promise<boolean>;
  hasPermission: (permission?: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AdminUserSession | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [phase, setPhase] = useState<AuthPhase>("initializing");
  const bootstrapped = useRef(false);

  const clearClientSession = useCallback(() => {
    setApiToken(null);
    setToken(null);
    setUser(null);
    setPhase("unauthenticated");
  }, []);

  // إسقاط الجلسة عند أي 401 غير قابل للإصلاح أو فقدان الصلاحيات
  useEffect(() => {
    setSessionExpiredHandler(clearClientSession);
    return () => setSessionExpiredHandler(null);
  }, [clearClientSession]);

  /**
   * التحقق الفعلي من المستخدم وصلاحياته عبر الخادم:
   * - يُستدعى عند كل فتح/إعادة فتح للوحة التحكم (أو استعادة من bfcache).
   * - يجدد رمز الوصول عبر HttpOnly Cookie ثم يطلب /admin/auth/me للتحقق
   *   من وجود المستخدم، نشاط حسابه، وصلاحياته الفعلية في قاعدة البيانات.
   */
  const verifySession = useCallback(async (): Promise<boolean> => {
    const refreshed = await refreshAdminSession();
    if (!refreshed) {
      clearClientSession();
      return false;
    }

    try {
      const me = await adminApi.getAdminMe();
      if (!isAuthorizedAdminSession(me.user)) {
        await logoutAdminSession();
        clearClientSession();
        return false;
      }
      setUser(me.user);
      setToken(getApiToken());
      setPhase("authenticated");
      return true;
    } catch {
      clearClientSession();
      return false;
    }
  }, [clearClientSession]);

  // التحقق عند إقلاع/فتح اللوحة (مرة واحدة بدون وميض) + عند الاستعادة من bfcache
  useEffect(() => {
    if (!bootstrapped.current) {
      bootstrapped.current = true;
      void verifySession();
    }

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setPhase("initializing");
        void verifySession();
      }
    };

    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [verifySession]);

  const login = async (username: string, password: string) => {
    const res = await adminApi.loginAdmin(username.trim(), password);
    if (!isAuthorizedAdminSession(res.user)) {
      await logoutAdminSession();
      clearClientSession();
      throw new Error("هذا الحساب لا يملك صلاحية الوصول إلى لوحة التحكم");
    }
    const accessToken = res.accessToken ?? res.token;
    setApiToken(accessToken);
    setToken(accessToken);
    setUser(res.user);
    setPhase("authenticated");
  };

  const logout = async () => {
    await logoutAdminSession();
    clearClientSession();
  };

  const hasPermission = useCallback(
    (permission?: string) => hasAdminPermission(user, permission),
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        phase,
        login,
        logout,
        verifySession,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
