import { Link } from "react-router-dom";
import { cases as casesApi } from "../../api/endpoints";
import { useAsync } from "../../hooks/useAsync";
import { useCaseExtras } from "../../hooks/useCaseExtras";
import { Card, EmptyState, ErrorBanner, Loading, PageHeader, StatusBadge } from "../../components/ui";
import { handoffClock } from "../../components/CaseRow";

function useCaseData() {
  const casesQ = useAsync(() => casesApi.list(), []);
  const list = casesQ.data?.items || [];
  const extras = useCaseExtras(list);
  return { casesQ, list, extras };
}

const deptName = (extras, id) =>
  (extras?.departments || []).find((d) => d.id === id)?.name || "Support team";

const fmt = (iso) =>
  iso
    ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : "no deadline";

export function Handoffs() {
  const { casesQ, list, extras } = useCaseData();
  const rows = [];
  for (const c of list) {
    for (const h of extras.data?.map?.[c.id]?.handoffs || []) rows.push({ c, h });
  }
  rows.sort((a, b) => new Date(b.h.created_at) - new Date(a.h.created_at));

  return (
    <div className="space-y-6">
      <PageHeader title="Handoffs" description="Track referrals between departments, including their current status and response deadlines." />
      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />
      {casesQ.loading || extras.loading ? (
        <Loading label="Loading handoffs…" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No handoffs yet"
          description="Handoffs appear here when a case owner refers a case to a team."
        />
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          {rows.map(({ c, h }) => (
            <Link
              key={h.id}
              to={`/cases/${c.id}?tab=handoffs`}
              className="block px-5 py-4 transition hover:bg-paper focus-visible:outline-offset-[-3px]"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-xs text-muted">{c.case_number}</span>
                <span className="min-w-0 text-sm font-semibold text-ink">{c.title}</span>
                <StatusBadge value={h.status} />
                <span className="ml-auto font-mono text-xs text-muted">{handoffClock(h)}</span>
              </div>
              <p className="mt-1 text-[13px] text-muted">
                {deptName(extras.data, h.receiving_department_id)}{h.deadline_at && ` · Response due ${fmt(h.deadline_at)}`}
              </p>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}

export function Swarms() {
  const { casesQ, list, extras } = useCaseData();
  const rows = list
    .map((c) => ({ c, s: extras.data?.map?.[c.id]?.swarm }))
    .filter((r) => r.s);

  return (
    <div className="space-y-6">
      <PageHeader title="Swarm rooms" description="Coordinate tasks and deadlines when several support teams are working on a case." />
      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />
      {casesQ.loading || extras.loading ? (
        <Loading label="Loading swarm rooms…" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No swarm rooms yet"
          description="A swarm room is suggested when a case involves three or more teams."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {rows.map(({ c, s }) => {
            const done = (s.tasks || []).filter((t) => t.status === "completed").length;
            const nextDeadline = (s.tasks || [])
              .filter((t) => t.deadline_at && t.status !== "completed")
              .map((t) => t.deadline_at)
              .sort()[0];
            return (
              <Link key={s.id} to={`/cases/${c.id}?tab=swarm`} className="block">
                <Card className="h-full p-5 transition hover:border-primary/40">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs text-muted">{c.case_number}</span>
                    <StatusBadge value={s.status} />
                    <span className="ml-auto font-mono text-xs text-muted">
                      {s.completion_percentage}%
                    </span>
                  </div>
                  <h2 className="mt-2 font-sans text-base font-semibold text-ink">{s.title}</h2>
                  <p className="mt-1 text-[13px] text-muted">
                    {(s.members || []).length} member{(s.members || []).length === 1 ? "" : "s"} ·{" "}
                    {done} of {(s.tasks || []).length} tasks complete
                    {nextDeadline ? ` · next deadline ${fmt(nextDeadline)}` : ""}
                  </p>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Crisis() {
  const { casesQ, list } = useCaseData();
  const flagged = list.filter((c) => c.is_crisis_flagged);

  return (
    <div className="space-y-6">
      <PageHeader title="Crisis flags" description="Review cases flagged by automated keyword checks and record your team’s response." />
      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />
      {casesQ.loading ? (
        <Loading label="Loading crisis flags…" />
      ) : flagged.length === 0 ? (
        <EmptyState
          title="No open crisis flags"
          description="Cases that require a safeguarding review will appear here."
        />
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          {flagged.map((c) => (
            <Link
              key={c.id}
              to={`/cases/${c.id}?tab=crisis`}
              className="block border-l-[3px] border-l-urgent px-5 py-4 transition hover:bg-paper focus-visible:outline-offset-[-3px]"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-xs text-muted">{c.case_number}</span>
                <span className="min-w-0 text-sm font-semibold text-ink">{c.title}</span>
                <span className="ml-auto text-xs font-semibold text-urgent">Review now</span>
              </div>
              <p className="mt-1 text-[13px] text-muted">
                Safeguarding flag raised
              </p>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
