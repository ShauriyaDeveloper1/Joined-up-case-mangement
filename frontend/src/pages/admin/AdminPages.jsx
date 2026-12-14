import { Link } from "react-router-dom";
import { cases as casesApi } from "../../api/endpoints";
import { useAsync } from "../../hooks/useAsync";
import { useCaseExtras } from "../../hooks/useCaseExtras";
import { Card, EmptyState, ErrorBanner, Loading, StatusBadge } from "../../components/ui";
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

function PageHead({ title, children }) {
  return (
    <div>
      <h1 className="text-3xl tracking-tight text-ink">{title}</h1>
      <p className="mt-1.5 text-muted">{children}</p>
    </div>
  );
}

export function Handoffs() {
  const { casesQ, list, extras } = useCaseData();
  const rows = [];
  for (const c of list) {
    for (const h of extras.data?.map?.[c.id]?.handoffs || []) rows.push({ c, h });
  }
  rows.sort((a, b) => new Date(b.h.created_at) - new Date(a.h.created_at));

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHead title="Handoffs">
        Every warm handoff across your cases, newest first. The 48-hour clock runs until a team
        accepts.
      </PageHead>
      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />
      {casesQ.loading || extras.loading ? (
        <Loading label="Loading handoffs…" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No handoffs yet"
          description="Handoffs appear here when a case owner refers a case to a team."
        />
      ) : (
        <Card className="p-1">
          {rows.map(({ c, h }) => (
            <Link
              key={h.id}
              to={`/cases/${c.id}?tab=handoffs`}
              className="block rounded-[8px] px-4 py-3.5 transition hover:bg-paper/70"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-xs text-muted">{c.case_number}</span>
                <span className="min-w-0 truncate text-sm font-medium text-ink">{c.title}</span>
                <StatusBadge value={h.status} />
                <span className="ml-auto font-mono text-xs text-muted">{handoffClock(h)}</span>
              </div>
              <p className="mt-1 text-[13px] text-muted">
                {deptName(extras.data, h.receiving_department_id)} · deadline {fmt(h.deadline_at)}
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
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHead title="Swarm rooms">
        Shared rooms for cases where three or more teams are involved.
      </PageHead>
      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />
      {casesQ.loading || extras.loading ? (
        <Loading label="Loading swarm rooms…" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No swarm rooms yet"
          description="A swarm room is suggested when a case involves three or more teams."
        />
      ) : (
        <div className="space-y-3">
          {rows.map(({ c, s }) => {
            const done = (s.tasks || []).filter((t) => t.status === "completed").length;
            const nextDeadline = (s.tasks || [])
              .filter((t) => t.deadline_at && t.status !== "completed")
              .map((t) => t.deadline_at)
              .sort()[0];
            return (
              <Link key={s.id} to={`/cases/${c.id}?tab=swarm`} className="block">
                <Card className="p-5 transition hover:border-primary/40">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs text-muted">{c.case_number}</span>
                    <StatusBadge value={s.status} />
                    <span className="ml-auto font-mono text-xs text-muted">
                      {s.completion_percentage}%
                    </span>
                  </div>
                  <p className="mt-1.5 text-[15px] font-medium text-ink">{s.title}</p>
                  <p className="mt-1 text-[13px] text-muted">
                    {(s.members || []).length} member{(s.members || []).length === 1 ? "" : "s"} ·{" "}
                    {done} of {(s.tasks || []).length} tasks done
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
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHead title="Crisis flags">
        Keyword safeguards awaiting a human. OneStory never diagnoses - a person always decides
        what happens next.
      </PageHead>
      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />
      {casesQ.loading ? (
        <Loading label="Loading crisis flags…" />
      ) : flagged.length === 0 ? (
        <EmptyState
          title="No open crisis flags"
          description="When a keyword safeguard fires, the case appears here for immediate human review."
        />
      ) : (
        <Card className="p-1">
          {flagged.map((c) => (
            <Link
              key={c.id}
              to={`/cases/${c.id}?tab=crisis`}
              className="block rounded-[8px] border-l-[3px] border-l-urgent px-4 py-3.5 transition hover:bg-paper/70"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-xs text-muted">{c.case_number}</span>
                <span className="min-w-0 truncate text-sm font-medium text-ink">{c.title}</span>
                <span className="ml-auto text-xs font-semibold text-urgent">Review now</span>
              </div>
              <p className="mt-1 text-[13px] text-muted">
                Safeguarding flag raised · owner on the case is notified
              </p>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
