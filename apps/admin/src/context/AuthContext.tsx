import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  adminApi,
  AdminUserSession,
  AuthStatusResponse,
  logoutAdminSession,
  refreshAdminSession,
  setApiToken,
  setSessionExpiredHandler,
} from "../services/api";

export type AuthPhase = "initializing" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: AdminUserSession | null;
  token: string | null;
  authStatus: AuthStatusResponse | null;
  isLoadingStatus: boolean;
  phase: AuthPhase;
  login: (password: string) => Promise<void>;
  claim: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AdminUserSession | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [phase, setPhase] = useState<AuthPhase>("initializing");
  const bootstrapped = useRef(false);

  const refreshStatus = async () => {
    setIsLoadingStatus(true);
    try {
      const status = await adminApi.getAuthStatus();
      setAuthStatus(status);
    } catch {
      setAuthStatus({
        isClaimed: false,
        hasEnvPasscode: false,
        adminProfile: {
          fullName: "أحمد محمد",
          roleLabel: "مدير النظام",
          avatarUrl: "/images/avatar-ahmed.jpg",
        },
      });
    } finally {
      setIsLoadingStatus(false);
    }
  };

  // إسقاط الجلسة عند أي 401 غير قابل للإصلاح (Refresh فشل)
  useEffect(() => {
    setSessionExpiredHandler(() => {
      setApiToken(null);
      setToken(null);
      setUser(null);
      setPhase("unauthenticated");
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  // استعادة الجلسة عند الإقلاع/تحديث الصفحة عبر HttpOnly Cookie (مرة واحدة)
  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;

    let cancelled = false;
    const bootstrap = async () => {
      const refreshed = await refreshAdminSession();
      if (cancelled) return;
      if (refreshed) {
        try {
          // يتخزّن الـ Access Token الجديد داخل apiFetch/refreshAdminSession
          await refreshAdminSession();
          const me = await adminApi.getAdminMe();
          if (cancelled) return;
          setUser(me.user);
          setToken(null);
          setPhase("authenticated");
        } catch {
          if (cancelled) return;
          setApiToken(null);
          setPhase("unauthenticated");
        }
      } else {
        setPhase("unauthenticated");
      }
      void refreshStatus();
    };
    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (password: string) => {
    const res = await adminApi.loginAdmin(password);
    const accessToken = res.accessToken ?? res.token;
    setApiToken(accessToken);
    setToken(accessToken);
    setUser(res.user);
    setPhase("authenticated");
  };

  const claim = async (password: string) => {
    const res = await adminApi.claimAdmin(password);
    const accessToken = res.accessToken ?? res.token;
    setApiToken(accessToken);
    setToken(accessToken);
    setUser(res.user);
    setPhase("authenticated");
    await refreshStatus();
  };

  const logout = async () => {
    // إبطال الجلسة على الخادم + إسقاط الحالة في الذاكرة
    await logoutAdminSession();
    setApiToken(null);
    setToken(null);
    setUser(null);
    setPhase("unauthenticated");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        authStatus,
        isLoadingStatus,
        phase,
        login,
        claim,
        logout,
        refreshStatus,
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
