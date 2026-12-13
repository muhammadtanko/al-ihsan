import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Lock, Mail, LogIn, AlertCircle } from "lucide-react";
import { useConsoleAuth } from "../console/auth/ConsoleAuthContext";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SHOW_DEMO_ACCOUNTS } from "../console/data/demoAccounts";
import { errorMessage } from "../lib/http";

interface LocationState {
  from?: string;
}

// The one sign-in for AL-IHSAN staff. Signing in opens the operations console
// (or the page the person was trying to reach); what they can open once inside
// is decided by the pages they've been given.
const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login } = useConsoleAuth();
  const from = (location.state as LocationState | null)?.from;

  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Already signed in: straight to the console.
  if (user) {
    return <Navigate to={from ?? `/console/${user.screens[0] ?? "dashboard"}`} replace />;
  }

  const signIn = async (email: string, password: string) => {
    setError(null);
    setLoading(true);
    try {
      const signedIn = await login(email, password);
      navigate(from ?? `/console/${signedIn.screens[0] ?? "dashboard"}`, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void signIn(form.email, form.password);
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center py-16 px-4">
      <div className="w-full max-w-md">
        <div className="bg-white p-8 shadow-xl rounded-2xl">
          <h1 className="text-3xl font-bold text-[#2E324D] mb-2 text-center">Staff Sign In</h1>
          <p className="text-gray-600 text-center mb-8">Sign in to the AL-IHSAN operations console</p>

          {error && (
            <div role="alert" className="flex items-center gap-2 bg-red-50 text-[#EC3338] border border-red-200 rounded-lg p-3 mb-6 text-sm">
              <AlertCircle size={18} className="shrink-0" /> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="font-semibold text-[#2E324D] text-sm">Email</label>
              <div className="flex items-center gap-3 mt-2 bg-gray-100 rounded-lg p-3">
                <Mail className="text-[#A8D235]" size={20} />
                <input
                  type="email"
                  required
                  autoComplete="username"
                  className="bg-transparent w-full outline-none"
                  placeholder="you@alihsan.example"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-[#2E324D] text-sm">Password</label>
              <div className="flex items-center gap-3 mt-2 bg-gray-100 rounded-lg p-3">
                <Lock className="text-[#A8D235]" size={20} />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  className="bg-transparent w-full outline-none"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="bg-[#A8D235] text-[#2E324D] w-full py-3.5 rounded-lg font-bold hover:bg-[#92bb2d] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In"} <LogIn size={20} />
            </button>
          </form>

          <p className="text-center text-gray-500 mt-6 text-xs">
            Accounts are created by an administrator. Forgot your password? Ask them to reset it.
          </p>
        </div>

        {SHOW_DEMO_ACCOUNTS && (
          <div className="mt-6 bg-[#2E324D] text-white rounded-2xl p-6 shadow-xl">
            <h2 className="text-base font-semibold mb-0.5">Demo accounts</h2>
            <p className="text-xs text-white/60 mb-3">One per role — click one to sign in instantly.</p>
            <div className="flex flex-col divide-y divide-white/10">
              {DEMO_ACCOUNTS.map((u) => (
                <button
                  key={u.email}
                  type="button"
                  disabled={loading}
                  onClick={() => void signIn(u.email, DEMO_PASSWORD)}
                  className="flex items-center justify-between gap-3 py-2.5 text-left bg-white/5 hover:bg-white/10 px-2 -mx-2 rounded disabled:opacity-60"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{u.name}</div>
                    <div className="text-[11px] text-white/50">{u.title}</div>
                  </div>
                  <div className="text-[11px] font-mono text-[#A8D235] shrink-0">{u.email}</div>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-white/40 mt-2">Password for all: {DEMO_PASSWORD}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default LoginPage;
