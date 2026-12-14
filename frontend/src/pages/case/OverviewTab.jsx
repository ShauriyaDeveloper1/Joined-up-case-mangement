import { useState } from "react";
import { cases as casesApi, users as usersApi, workflows } from "../../api/endpoints";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../context/ToastContext";
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Loading,
  SectionTitle,
  Spinner,
  StatusBadge,
} from "../../components/ui";
import { formatDate, titleCase } from "../../lib/format";

function useUserNames() {
  const q = useAsync(() => usersApi.list().catch(() => []), []);
  const map = {};
  for (const u of q.data || []) map[u.id] = u;
  return map;
}

export default function OverviewTab({ caseData, refreshCase, user, isStudent }) {
  const { push } = useToast();
  const users = useUserNames();
  const [checkIn, setCheckIn] = useState({
    feeling_better: true,
    needs_more_support: false,
    notes: "",
  });
  const [busy, setBusy] = useState(false);

  const routingQ = useAsync(() => casesApi.routeTeams(caseData.id), [caseData.id]);

  const nameOf = (id) => {
    if (!id) return "—";
    if (id === user?.id) return `${user.full_name} (you)`;
    return users[id]?.full_name || `${id.slice(0, 8)}…`;
  };

  async function submitCheckIn(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await casesApi.checkIn(caseData.id, {
        feeling_better: checkIn.feeling_better,
        needs_more_support: checkIn.needs_more_support,
        notes: checkIn.notes.trim() || null,
      });
      push("Thanks for checking in.", "success");
      setCheckIn({ feeling_better: true, needs_more_support: false, notes: "" });
      refreshCase();
    } catch (err) {
      push(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  const canCheckIn =
    (isStudent || user?.role === "case_owner") && caseData.status !== "closed";

  return (
    <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
      <div className="space-y-5">
        {/* Details */}
        <Card className="p-5">
          <SectionTitle title="Case details" />
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
            {caseData.description || "No description has been added to this case yet."}
          </p>

          <dl className="mt-5 grid gap-x-6 gap-y-3.5 pt-1 sm:grid-cols-2">
            {[
              ["Case number", <span className="font-mono font-semibold">{caseData.case_number}</span>],
              ["Category", <Badge tone="violet">{caseData.category}</Badge>],
              ["Status", <StatusBadge value={caseData.status} />],
              ["Priority", <StatusBadge value={caseData.priority} />],
              ["Current stage", <span className="font-medium">{caseData.current_stage}</span>],
              ["Opened", <span>{formatDate(caseData.created_at)}</span>],
              ["Last updated", <span>{formatDate(caseData.updated_at)}</span>],
              [
                "Follow-up due",
                <span className={caseData.follow_up_date ? "font-medium text-amber-600" : ""}>
                  {caseData.follow_up_date ? formatDate(caseData.follow_up_date) : "Not scheduled"}
                </span>,
              ],
            ].map(([label, value], i) => (
              <div key={i}>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {label}
                </dt>
                <dd className="mt-1 text-sm text-slate-700">{value}</dd>
              </div>
            ))}
          </dl>

          {caseData.status === "closed" ? (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Closure reason
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-600">
                {caseData.closure_reason}
              </p>
              <p className="mt-2 text-xs text-slate-400">Closed {formatDate(caseData.closed_at)}</p>
            </div>
          ) : null}
        </Card>

        {/* Recommended teams */}
        <Card className="p-5">
          <SectionTitle
            title="Recommended support teams"
            subtitle="Suggestions are based on the case category, description, and activity."
          />
          {routingQ.loading ? (
            <Loading label="Analysing…" />
          ) : routingQ.error ? (
            <ErrorBanner error={routingQ.error} onRetry={routingQ.reload} />
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <Badge tone={routingQ.data?.swarm_suggested ? "danger" : "slate"}>
                  {routingQ.data?.swarm_suggested ? "Multi-team swarm suggested" : "Single team"}
                </Badge>
                <span className="text-xs text-slate-500">
                  {routingQ.data?.suggestion_reason}
                </span>
              </div>

              {(routingQ.data?.recommended_departments || []).length === 0 ? (
                <EmptyState icon="" title="No recommendation yet" description="Add more detail to the case description to get better routing suggestions." />
              ) : (
                <div className="space-y-2.5">
                  {routingQ.data.recommended_departments.map((r) => (
                    <div
                      key={r.department_id}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-xs font-bold text-brand-600">
                        {r.department_code}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-800">{r.department_name}</p>
                          <span className="text-xs font-semibold text-success-600">
                            {Math.round(r.confidence * 100)}% confidence
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">{r.reason}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {r.matched_needs.map((n) => (
                            <span
                              key={n}
                              className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium capitalize text-slate-500"
                            >
                              {titleCase(n)}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      <div className="space-y-5">
        {/* People */}
        <Card className="p-5">
          <SectionTitle title="People on this case" />
          <ul className="space-y-3.5">
            {[
              ["Student", caseData.student_id],
              ["Primary case owner", caseData.primary_owner_id],
              ["Opened by", caseData.created_by_id],
            ].map(([label, id]) => (
              <li key={label} className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-500">{label}</span>
                <span className="truncate text-sm font-medium text-slate-800">{nameOf(id)}</span>
              </li>
            ))}
          </ul>
        </Card>

        {/* Check-in */}
        {canCheckIn ? (
          <Card className="p-5">
            <SectionTitle
              title={isStudent ? "How are you doing?" : "Record a check-in"}
              subtitle="Review updates the student has shared with the case owner."
            />
            <form onSubmit={submitCheckIn} className="space-y-4">
              <div>
                <span className="label">Feeling better than last time?</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    [true, "Yes, a bit "],
                    [false, "Not really "],
                  ].map(([val, lbl]) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setCheckIn((c) => ({ ...c, feeling_better: val }))}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                        checkIn.feeling_better === val
                          ? "border-brand-500 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <input
                  type="checkbox"
                  checked={checkIn.needs_more_support}
                  onChange={(e) =>
                    setCheckIn((c) => ({ ...c, needs_more_support: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="text-sm text-slate-600">
                  I need more support right now
                  <span className="mt-0.5 block text-xs text-slate-400">
                    Your case owner sees this right away.
                  </span>
                </span>
              </label>

              <Field label="Anything to add?">
                <textarea
                  rows={3}
                  className="input resize-y"
                  placeholder="Optional note…"
                  value={checkIn.notes}
                  onChange={(e) => setCheckIn((c) => ({ ...c, notes: e.target.value }))}
                />
              </Field>

              <button disabled={busy} className="btn-primary w-full">
                {busy ? <Spinner className="h-4 w-4" /> : null}
                Submit check-in
              </button>
            </form>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
