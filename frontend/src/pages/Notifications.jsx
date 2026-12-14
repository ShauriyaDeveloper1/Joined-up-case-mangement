import { useMemo } from "react";
import { Link } from "react-router-dom";
import { workflows } from "../api/endpoints";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../context/ToastContext";
import { Card, EmptyState, ErrorBanner, Loading } from "../components/ui";
import { relativeTime } from "../lib/format";

function EventIcon({ type }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };
  if (String(type).includes("consent")) {
    return (
      <svg {...common}>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 118 0v3" />
      </svg>
    );
  }
  if (String(type).includes("crisis")) {
    return (
      <svg {...common}>
        <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
        <path d="M4 22v-7" />
      </svg>
    );
  }
  if (String(type).includes("handoff") || String(type).includes("escalat")) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  if (String(type).includes("swarm")) {
    return (
      <svg {...common}>
        <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1" />
    </svg>
  );
}

function NotificationItem({ n, onRead }) {
  const isConsent = String(n.event_type).includes("consent");
  const withdrawn = isConsent && /withdraw/i.test(`${n.title} ${n.message}`);
  const accent = isConsent
    ? withdrawn
      ? "border-l-urgent"
      : "border-l-success-600"
    : "border-l-line";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onRead(n)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onRead(n);
        }
      }}
      className={`flex w-full cursor-pointer items-start gap-3 rounded-[10px] border border-l-[3px] border-line bg-surface px-4 py-3.5 text-left transition hover:bg-paper/70 ${accent}`}
    >
      <span
        className={`mt-0.5 shrink-0 ${
          isConsent
            ? withdrawn
              ? "text-urgent"
              : "text-success-700"
            : n.is_read
              ? "text-muted"
              : "text-primary"
        }`}
      >
        <EventIcon type={n.event_type} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={`text-sm ${n.is_read ? "text-muted" : "font-medium text-ink"}`}>
            {n.title}
          </p>
          {!n.is_read ? <span className="h-1.5 w-1.5 rounded-full bg-primary" /> : null}
        </div>
        <p className="mt-0.5 text-sm text-muted">{n.message}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-muted/80">
          <span className="font-mono">{relativeTime(n.created_at)}</span>
          {n.case_id ? (
            <Link
              to={`/cases/${n.case_id}`}
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-primary hover:underline"
            >
              Open case
            </Link>
          ) : null}
          {!n.is_read ? <span className="text-primary">Mark read</span> : null}
        </div>
      </div>
    </div>
  );
}

export default function Notifications() {
  const { push } = useToast();
  const q = useAsync(() => workflows.notifications(), []);
  const list = q.data || [];
  const unread = list.filter((n) => !n.is_read);

  const groups = useMemo(() => {
    const today = [];
    const earlier = [];
    const now = new Date();
    for (const n of list) {
      const sameDay = new Date(n.created_at).toDateString() === now.toDateString();
      (sameDay ? today : earlier).push(n);
    }
    return [
      ["Today", today],
      ["Earlier", earlier],
    ];
  }, [list]);

  async function markRead(n) {
    if (n.is_read) return;
    try {
      await workflows.markRead(n.id);
      q.setData((prev) =>
        (prev || []).map((x) =>
          x.id === n.id ? { ...x, is_read: true, read_at: new Date().toISOString() } : x,
        ),
      );
    } catch (err) {
      push(err.message, "error");
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <ErrorBanner error={q.error} onRetry={q.reload} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-3xl tracking-tight text-ink">Notifications</h2>
          <p className="mt-1 text-sm text-muted">
            {unread.length} unread of {list.length}
          </p>
        </div>
        {unread.length > 0 ? (
          <button
            className="btn-secondary"
            onClick={() =>
              Promise.all(unread.map((n) => workflows.markRead(n.id).catch(() => null))).then(
                () => {
                  q.setData((prev) =>
                    (prev || []).map((x) => ({
                      ...x,
                      is_read: true,
                      read_at: x.read_at || new Date().toISOString(),
                    })),
                  );
                  push("All notifications marked as read.", "success");
                },
              )
            }
          >
            Mark all as read
          </button>
        ) : null}
      </div>

      {q.loading ? (
        <Loading label="Loading notifications…" />
      ) : list.length === 0 ? (
        <EmptyState
          title="No notifications"
          description="Handoffs, swarm tasks and summary approvals will show up here."
          action={
            <Link to="/cases" className="btn-primary">
              Browse cases
            </Link>
          }
        />
      ) : (
        groups.map(([label, items]) =>
          items.length ? (
            <section key={label}>
              <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">
                {label}
              </h3>
              <div className="space-y-2">
                {items.map((n) => (
                  <NotificationItem key={n.id} n={n} onRead={markRead} />
                ))}
              </div>
            </section>
          ) : null,
        )
      )}
    </div>
  );
}
