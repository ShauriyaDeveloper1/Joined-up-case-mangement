import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Spinner } from "../components/ui";

const DEMO = [
  ["Student", "maya.student@onestory.edu"],
  ["Case Owner", "olivia.owner@onestory.edu"],
  ["Referrer", "rita.referrer@onestory.edu"],
  ["Counselling", "coun.lead@onestory.edu"],
  ["Financial Aid", "finaid.lead@onestory.edu"],
  ["Accommodation", "housing.lead@onestory.edu"],
];

export default function Login() {
  const { user, login } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const { state } = useLocation();
  const destination = state?.from || "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    document.title = "Sign in · OneStory";
  }, []);

  if (user) return <Navigate to={destination} replace />;

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-[100svh] lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <div className="relative flex h-full flex-col justify-between p-12">
          <Link to="/" className="flex w-fit items-center gap-3" aria-label="OneStory home">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-sm font-black text-white">
              OS
            </span>
            <span className="text-xl font-bold text-white">OneStory</span>
          </Link>

          <div className="max-w-md">
            <h1 className="text-3xl font-bold leading-tight text-white">
              Tell it once.
              <br />
              Get handed off warmly.
              <br />
              <span className="text-primary-200">
                Get a team around you.
              </span>
            </h1>
            <p className="mt-5 text-sm leading-relaxed text-slate-400">
              A consent-based case management platform for university student support. One story,
              shared only with the people you choose — with every access recorded and visible to
              you.
            </p>
            <ul className="mt-8 space-y-3 text-sm text-slate-300">
              {[
                "Consent-driven sharing, per department and per scope",
                "Warm handoffs with a 48-hour escalation safety net",
                "Automatic multi-team swarms for complex cases",
              ].map((t) => (
                <li key={t} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-xs text-brand-300">
                    ✓
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-slate-600">OneStory · Joined-Up Case Management</p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Link to="/" className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-sm font-black text-white" aria-label="OneStory home">
              OS
            </Link>
          </div>

          <h2 className="text-3xl font-bold tracking-tight text-slate-900">Welcome back</h2>
          <p className="mt-1.5 text-sm text-slate-500">Sign in to continue to your cases.</p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            {error ? (
              <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
                {error}
              </div>
            ) : null}

            <div>
              <label className="label">Email address</label>
              <input
                type="email"
                required
                autoComplete="email"
                className="input"
                placeholder="you@onestory.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="label">Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                className="input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? <Spinner className="h-4 w-4" /> : null}
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-500">
            New here?{" "}
            <Link to="/register" className="font-semibold text-brand-600 hover:underline">
              Create an account
            </Link>
          </p>

          <div className="mt-8 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Demo accounts (password: DemoPass123!)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DEMO.map(([label, mail]) => (
                <button
                  key={mail}
                  type="button"
                  onClick={() => {
                    setEmail(mail);
                    setPassword("DemoPass123!");
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
