import { useEffect } from "react";
import { titleCase } from "../lib/format";

/* ------------------------------ Spinner ----------------------------- */
export function Spinner({ className = "h-5 w-5", label }) {
  return (
    <span className="inline-flex items-center gap-2 text-slate-500">
      <svg
        className={`animate-spin ${className}`}
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
      >
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
      </svg>
      {label ? <span className="text-sm">{label}</span> : null}
    </span>
  );
}

export function Loading({ label = "Loading…" }) {
  return (
    <div className="flex items-center justify-center gap-3 py-14">
      <Spinner label={label} />
    </div>
  );
}

/* ------------------------------ Badges ------------------------------ */
const TONES = {
  slate: "bg-paper text-muted ring-line",
  sky: "bg-waiting-50 text-waiting-700 ring-waiting-200",
  brand: "bg-done text-primary ring-[#C8D6CB]",
  success: "bg-done text-success-700 ring-success-200",
  amber: "bg-waiting-50 text-waiting-700 ring-waiting-200",
  danger: "bg-urgent-50 text-urgent ring-urgent-200",
  violet: "bg-line/40 text-ink ring-line",
};

export const TONE_KEYS = Object.keys(TONES);

const STATUS_TONES = {
  // case status
  open: "brand",
  in_progress: "brand",
  waiting_student: "amber",
  closed: "slate",
  // priority
  low: "slate",
  medium: "slate",
  high: "amber",
  urgent: "danger",
  // handoff
  pending_student_confirmation: "amber",
  pending_acceptance: "sky",
  accepted: "success",
  rejected: "danger",
  escalated: "danger",
  cancelled: "slate",
  proposed: "sky",
  confirmed: "brand",
  completed: "success",
  // swarm
  active: "success",
  pending: "slate",
  blocked: "danger",
  // consent
  withdrawn: "slate",
  // summary / video
  pending_review: "amber",
  approved: "success",
  // transcript source
  video: "slate",
  text: "brand",
  // crisis
  pending_human_review: "danger",
  reviewed_by_human: "slate",
  // stages
  default: "slate",
};

export function toneFor(key) {
  return STATUS_TONES[key] || "slate";
}

export function Badge({ children, tone = "slate", className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${TONES[tone] || TONES.slate} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ value, className }) {
  if (!value) return null;
  return (
    <Badge tone={toneFor(value)} className={className}>
      {titleCase(value)}
    </Badge>
  );
}

/* ------------------------------ Cards ------------------------------- */
export function Card({ className = "", children, ...rest }) {
  return (
    <div className={`card ${className}`} {...rest}>
      {children}
    </div>
  );
}

export function PageHeader({ title, description, action }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-line pb-5 sm:pb-6">
      <div className="min-w-0">
        <h1 className="text-4xl leading-tight tracking-tight text-ink sm:text-[42px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-muted sm:text-[15px]">{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function SectionTitle({ title, subtitle, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
      <div className="min-w-0">
        <h2 className="font-sans text-base font-semibold leading-snug text-ink">{title}</h2>
        {subtitle ? <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------ Forms ------------------------------- */
export function Field({ label, hint, error, children, className = "" }) {
  return (
    <div className={className}>
      {label ? <label className="label">{label}</label> : null}
      {children}
      {hint && !error ? <p className="mt-1.5 text-xs text-slate-400">{hint}</p> : null}
      {error ? <p className="mt-1.5 text-xs font-medium text-danger-600">{error}</p> : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2.5 disabled:opacity-50"
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
          checked ? "bg-brand-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ease-out ${
            checked ? "translate-x-[18px]" : "translate-x-0.5"
          }`}
        />
      </span>
      {label ? <span className="text-sm text-slate-600">{label}</span> : null}
    </button>
  );
}

/* ------------------------------ Modal ------------------------------- */
export function Modal({ open, onClose, title, subtitle, children, footer, size = "md" }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  const width =
    size === "lg" ? "max-w-3xl" : size === "xl" ? "max-w-5xl" : size === "sm" ? "max-w-sm" : "max-w-xl";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-[8svh] animate-[fadeGroup_.2s_ease-out]">
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden
      />
      <div className={`relative w-full ${width} animate-[slideOnly_.2s_ease-out]`}>
        <div className="card overflow-hidden">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{title}</h3>
              {subtitle ? <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p> : null}
            </div>
            <button
              onClick={onClose}
              className="-mr-1 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close"
            >
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="max-h-[65svh] overflow-y-auto px-6 py-5">{children}</div>
          {footer ? (
            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* --------------------------- Empty / Error -------------------------- */
export function EmptyState({ icon = "", title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-paper px-5 py-8 text-center">
      {icon ? <div className="mb-3 text-3xl">{icon}</div> : null}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({ error, onRetry }) {
  if (!error) return null;
  const forbidden = error.status === 403;
  return (
    <div
      className={`flex items-start justify-between gap-4 rounded-xl border px-4 py-3 text-sm ${
        forbidden
          ? "border-amber-200 bg-amber-50 text-amber-800"
          : "border-danger-200 bg-danger-50 text-danger-700"
      }`}
    >
      <span>
        {forbidden ? (
          <>
            <strong className="font-semibold">No access yet.</strong> The student may not have
            consented to share this section with your team.
          </>
        ) : (
          <>
            <strong className="font-semibold">Something went wrong.</strong>{" "}
            {error.message || String(error)}
          </>
        )}
      </span>
      {onRetry ? (
        <button onClick={onRetry} className="shrink-0 font-semibold underline hover:no-underline">
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function InfoBanner({ children, tone = "brand" }) {
  const tones = {
    brand: "border-brand-200 bg-brand-50 text-brand-800",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
    slate: "border-slate-200 bg-slate-50 text-slate-600",
    danger: "border-danger-200 bg-danger-50 text-danger-700",
  };
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${tones[tone] || tones.brand}`}>{children}</div>
  );
}

/* --------------------------- Progress bar --------------------------- */
export function ProgressBar({ value = 0, tone = "brand" }) {
  const colors = {
    brand: "bg-brand-600",
    success: "bg-success-500",
    amber: "bg-amber-500",
    danger: "bg-danger-500",
  };
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className={`h-full rounded-full transition-all duration-500 ${colors[tone] || colors.brand}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

/* ------------------------------ Tabs ------------------------------- */
export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-paper p-1.5" aria-label="Case sections" role="group">
      {tabs.map((t) => {
        const isActive = t.key === active;
        return (
          <button
            key={t.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(t.key)}
            className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium transition ${
              isActive
                ? "bg-surface text-primary ring-1 ring-line"
                : "text-muted hover:bg-surface hover:text-ink"
            }`}
          >
            {t.label}
            {t.count !== undefined && t.count !== null ? (
              <span
                className={`ml-1.5 rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                  isActive ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-500"
                }`}
              >
                {t.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------- Avatar ------------------------------- */
const AVATAR_TONES = [
  "bg-brand-100 text-brand-700",
  "bg-success-100 text-success-700",
  "bg-amber-100 text-amber-700",
  "bg-waiting-100 text-waiting-700",
  "bg-line/60 text-ink",
  "bg-danger-100 text-danger-700",
];

export function Avatar({ name = "?", size = "h-8 w-8", title }) {
  const initials = String(name)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  let hash = 0;
  for (const ch of String(name)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const tone = AVATAR_TONES[hash % AVATAR_TONES.length];
  return (
    <span
      title={title || name}
      className={`inline-flex ${size} shrink-0 items-center justify-center rounded-full text-xs font-bold ${tone}`}
    >
      {initials || "?"}
    </span>
  );
}

/* --------------------------- Misc helpers -------------------------- */
export function StatCard({ label, value, hint, tone = "brand", icon }) {
  const tones = {
    brand: "bg-brand-50 text-brand-600",
    success: "bg-success-50 text-success-600",
    amber: "bg-amber-50 text-amber-600",
    danger: "bg-danger-50 text-danger-600",
    sky: "bg-sky-50 text-sky-600",
    slate: "bg-slate-100 text-slate-600",
  };
  return (
    <Card className="flex items-start gap-4 p-5">
      <span className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ${tones[tone]}`}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-0.5 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
        {hint ? <p className="mt-0.5 truncate text-xs text-slate-400">{hint}</p> : null}
      </div>
    </Card>
  );
}

export function InlineSpinner() {
  return <Spinner className="h-4 w-4" />;
}
