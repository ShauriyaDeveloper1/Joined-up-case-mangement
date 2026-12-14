import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Spinner } from "../components/ui";
import { titleCase } from "../lib/format";

const ROLES = [
  {
    value: "student",
    label: "Student",
    hint: "Tell your story once and control who sees it.",
    icon: "",
  },
  {
    value: "referrer",
    label: "Referrer",
    hint: "Refer a student and warm-hand them to a team.",
    icon: "",
  },
  {
    value: "case_owner",
    label: "Case Owner",
    hint: "Own cases end-to-end and coordinate support.",
    icon: "",
  },
  {
    value: "support_team",
    label: "Support Team",
    hint: "Deliver counselling, finance or housing support.",
    icon: "",
  },
];

export default function Register() {
  const { user, register } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "Create account · OneStory";
  }, []);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "student",
    student_number: "",
    program: "",
    year_of_study: "",
    staff_number: "",
    title: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (user) return <Navigate to="/dashboard" replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const isStudent = form.role === "student";

  async function submit(e) {
    e.preventDefault();
    setError(null);

    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    const payload = {
      full_name: form.full_name.trim(),
      email: form.email.trim(),
      password: form.password,
      role: form.role,
    };

    if (isStudent) {
      if (form.student_number.trim()) payload.student_number = form.student_number.trim();
      if (form.program.trim()) payload.program = form.program.trim();
      if (form.year_of_study) payload.year_of_study = Number(form.year_of_study);
    } else {
      if (form.staff_number.trim()) payload.staff_number = form.staff_number.trim();
      if (form.title.trim()) payload.title = form.title.trim();
    }

    setBusy(true);
    try {
      await register(payload);
      push(`Welcome to OneStory, ${form.full_name.split(" ")[0]}!`, "success");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[100svh] items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-2xl">
        <div className="mb-7 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-sm font-black text-white">
            OS
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
            Create your account
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Choose how you'll use OneStory — you can sign in right after registering.
          </p>
        </div>

        <form onSubmit={submit} className="card p-6 sm:p-7">
          {error ? (
            <div className="mb-5 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
              {error}
            </div>
          ) : null}

          <div>
            <span className="label">I am a…</span>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {ROLES.map((r) => {
                const active = form.role === r.value;
                return (
                  <button
                    type="button"
                    key={r.value}
                    onClick={() => setForm((f) => ({ ...f, role: r.value }))}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      active
                        ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-base">{r.icon}</span>
                      <span
                        className={`text-sm font-semibold ${active ? "text-brand-700" : "text-slate-800"}`}
                      >
                        {r.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-snug text-slate-500">{r.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">Full name</label>
              <input
                required
                minLength={2}
                className="input"
                placeholder="Maya Sharma"
                value={form.full_name}
                onChange={set("full_name")}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="label">Email address</label>
              <input
                type="email"
                required
                className="input"
                placeholder="you@onestory.edu"
                value={form.email}
                onChange={set("email")}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="label">Password</label>
              <input
                type="password"
                required
                minLength={8}
                className="input"
                placeholder="At least 8 characters"
                value={form.password}
                onChange={set("password")}
              />
            </div>

            {isStudent ? (
              <>
                <div>
                  <label className="label">Student number</label>
                  <input
                    className="input"
                    placeholder="Generated if left blank"
                    value={form.student_number}
                    onChange={set("student_number")}
                  />
                </div>
                <div>
                  <label className="label">Year of study</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    className="input"
                    placeholder="e.g. 2"
                    value={form.year_of_study}
                    onChange={set("year_of_study")}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Program</label>
                  <input
                    className="input"
                    placeholder="e.g. BSc Computer Science"
                    value={form.program}
                    onChange={set("program")}
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="label">Staff number</label>
                  <input
                    className="input"
                    placeholder="Generated if left blank"
                    value={form.staff_number}
                    onChange={set("staff_number")}
                  />
                </div>
                <div>
                  <label className="label">Job title</label>
                  <input
                    className="input"
                    placeholder="e.g. Senior Advisor"
                    value={form.title}
                    onChange={set("title")}
                  />
                </div>
              </>
            )}
          </div>

          <button type="submit" disabled={busy} className="btn-primary mt-6 w-full">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            {busy ? "Creating account…" : `Create ${titleCase(form.role)} account`}
          </button>

          <p className="mt-4 text-center text-sm text-slate-500">
            Already have an account?{" "}
            <Link to="/login" className="font-semibold text-brand-600 hover:underline">
              Sign in
            </Link>
          </p>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          Staff departments are assigned by a case owner after registration.
        </p>
      </div>
    </div>
  );
}
