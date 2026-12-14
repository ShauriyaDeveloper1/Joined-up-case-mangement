import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { auth as authApi } from "../api/endpoints";
import { clearSession, getToken } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!getToken()) {
      setLoading(false);
      return;
    }
    authApi
      .me()
      .then((profile) => {
        if (!cancelled) setUser(profile);
      })
      .catch(() => {
        if (!cancelled) clearSession();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const token = await authApi.login(email, password);
    localStorage.setItem("onestory_token", token.access_token);
    localStorage.setItem("onestory_user_id", token.user_id);
    localStorage.setItem("onestory_role", token.role);
    const profile = await authApi.me();
    setUser(profile);
    return profile;
  }, []);

  const register = useCallback(async (payload) => {
    await authApi.register(payload);
    return authApi.login(payload.email, payload.password).then(async (token) => {
      localStorage.setItem("onestory_token", token.access_token);
      localStorage.setItem("onestory_user_id", token.user_id);
      localStorage.setItem("onestory_role", token.role);
      const profile = await authApi.me();
      setUser(profile);
      return profile;
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      register,
      logout,
      isStudent: user?.role === "student",
      isCaseOwner: user?.role === "case_owner",
      isSupport: user?.role === "support_team",
      isReferrer: user?.role === "referrer",
      isStaff: user && user.role !== "student",
    }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
