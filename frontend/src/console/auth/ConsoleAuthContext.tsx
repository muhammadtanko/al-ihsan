import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { http, tokenStore, UNAUTHORIZED_EVENT } from "../../lib/http";
import type { ConsoleUser, ScreenId } from "../types";

const SESSION_KEY = "alihsan_console_session";
export const ME_QUERY_KEY = ["console", "me"] as const;

interface ConsoleAuthContextValue {
  user: ConsoleUser | null;
  isAuthenticated: boolean;
  // The pages this person may open right now (as granted by role + administrator).
  screens: ScreenId[];
  login: (email: string, password: string) => Promise<ConsoleUser>;
  logout: () => void;
}

const ConsoleAuthContext = createContext<ConsoleAuthContextValue | undefined>(undefined);

// The profile is remembered next to the token so a reload renders straight
// away; it is re-checked against the server immediately afterwards.
function readSession(): ConsoleUser | null {
  if (!tokenStore.get()) return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const user = raw ? (JSON.parse(raw) as ConsoleUser) : null;
    return user && Array.isArray(user.screens) ? user : null;
  } catch {
    return null;
  }
}

function writeSession(user: ConsoleUser | null) {
  try {
    if (user) localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore storage errors (e.g. private browsing) */
  }
}

export function ConsoleAuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<ConsoleUser | null>(() => readSession());

  const endSession = useCallback(() => {
    tokenStore.clear();
    writeSession(null);
    setUser(null);
    // Nothing from this person's session may leak into the next one.
    qc.clear();
  }, [qc]);

  // Re-check the session on load, on focus and periodically so a change an
  // administrator makes to this person's pages shows up without a re-login.
  const me = useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: () => http.get<ConsoleUser>("/auth/me"),
    enabled: !!user,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  useEffect(() => {
    if (me.data) {
      setUser(me.data);
      writeSession(me.data);
    }
  }, [me.data]);

  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, endSession);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, endSession);
  }, [endSession]);

  const login = useCallback(
    async (email: string, password: string): Promise<ConsoleUser> => {
      const { token, user: signedIn } = await http.post<{ token: string; user: ConsoleUser }>("/auth/login", {
        email: email.trim(),
        password,
      });
      qc.clear();
      tokenStore.set(token);
      writeSession(signedIn);
      setUser(signedIn);
      return signedIn;
    },
    [qc],
  );

  const value = useMemo<ConsoleAuthContextValue>(
    () => ({ user, isAuthenticated: !!user, screens: user?.screens ?? [], login, logout: endSession }),
    [user, login, endSession],
  );

  return <ConsoleAuthContext.Provider value={value}>{children}</ConsoleAuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConsoleAuth(): ConsoleAuthContextValue {
  const ctx = useContext(ConsoleAuthContext);
  if (!ctx) throw new Error("useConsoleAuth must be used within a ConsoleAuthProvider");
  return ctx;
}
