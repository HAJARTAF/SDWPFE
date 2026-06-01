/**
 * Auth context.
 *
 * Owns:
 *   - the in-memory `user` + `tenant` snapshot
 *   - the boot-time hydration (calls /api/auth/me using a stored token if any)
 *   - login / register / logout helpers that persist the token + refresh state
 *
 * Components consume via `useAuth()`. Routes can guard themselves either with
 * `useAuth()` + a redirect effect, or with `<RequireAuth>` for the common case.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { api, tokenStore, type AuthResponse, type Tenant, type User } from "./api";

interface AuthState {
  user: User | null;
  tenant: Tenant | null;
  /** True while we're doing the initial /me hydration on mount. */
  loading: boolean;
}

interface AuthContextValue extends AuthState {
  login(input: { email: string; password: string }): Promise<void>;
  register(input: {
    name: string;
    email: string;
    password: string;
    companyName: string;
    sector: Tenant["sector"];
  }): Promise<void>;
  logout(): Promise<void>;
  /** Refresh user+tenant from the server (e.g. after accepting an invite). */
  refresh(): Promise<void>;
  /** Set state directly when we already have a fresh AuthResponse in hand. */
  applyAuth(res: AuthResponse): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, tenant: null, loading: true });

  const applyAuth = useCallback((res: AuthResponse) => {
    if (res.token) tokenStore.set(res.token);
    setState({ user: res.user, tenant: res.tenant, loading: false });
  }, []);

  const refresh = useCallback(async () => {
    try {
      const me = await api.auth.me();
      setState({ user: me.user, tenant: me.tenant, loading: false });
    } catch {
      tokenStore.clear();
      setState({ user: null, tenant: null, loading: false });
    }
  }, []);

  // Boot-time hydration: if we have either a token or a cookie, try /me.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const hasToken = !!tokenStore.get();
      // Even without a token in localStorage, we still try /me — the user may
      // have a valid httpOnly cookie set by a previous browser session.
      if (!hasToken && typeof document !== "undefined" && !document.cookie.includes("sdw_token")) {
        if (!cancelled) setState({ user: null, tenant: null, loading: false });
        return;
      }
      try {
        const me = await api.auth.me();
        if (!cancelled) setState({ user: me.user, tenant: me.tenant, loading: false });
      } catch {
        if (!cancelled) {
          tokenStore.clear();
          setState({ user: null, tenant: null, loading: false });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login: AuthContextValue["login"] = useCallback(
    async (input) => {
      const res = await api.auth.login(input);
      applyAuth(res);
    },
    [applyAuth],
  );

  const register: AuthContextValue["register"] = useCallback(
    async (input) => {
      const res = await api.auth.register(input);
      applyAuth(res);
    },
    [applyAuth],
  );

  const logout: AuthContextValue["logout"] = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      /* ignore — we still clear locally */
    }
    tokenStore.clear();
    setState({ user: null, tenant: null, loading: false });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, logout, refresh, applyAuth }),
    [state, login, register, logout, refresh, applyAuth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth() must be used inside <AuthProvider>");
  return ctx;
}

/**
 * Drop-in guard for routes that require a signed-in user. Redirects to
 * /login while preserving the originally requested URL.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      const here =
        typeof window !== "undefined" ? window.location.pathname + window.location.search : "/";
      navigate({ to: "/login", search: { next: here } });
    }
  }, [user, loading, navigate]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Loading…</div>
      </div>
    );
  }
  if (!user) return null; // redirect in flight
  return <>{children}</>;
}
