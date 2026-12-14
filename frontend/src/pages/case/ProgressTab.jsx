import { workflows } from "../../api/endpoints";
import { useAsync } from "../../hooks/useAsync";
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Loading,
  ProgressBar,
  SectionTitle,
} from "../../components/ui";
import { formatDate } from "../../lib/format";

const STAGES = [
  "Case Opened",
  "Story Submitted",
  "Consent Confirmed",
  "Summary Approved",
  "Handoff Initiated",
  "Handoff Accepted",
  "Support Underway",
  "Swarm Active",
  "Case Closed",
];

const STAGE_ICONS = {
  "Case Opened": "",
  "Story Submitted": "",
  "Consent Confirmed": "",
  "Summary Approved": "",
  "Handoff Initiated": "",
  "Handoff Accepted": "",
  "Support Underway": "",
  "Swarm Active": "",
  "Case Closed": "",
};

export default function ProgressTab({ caseData }) {
  const q = useAsync(() => workflows.progress(caseData.id), [caseData.id]);
  const data = q.data;

  if (q.loading) return <Loading label="Loading progress…" />;
  if (q.error) return <ErrorBanner error={q.error} onRetry={q.reload} />;
  if (!data) return <EmptyState icon="" title="No progress data yet" />;

  const completed = new Set(data.events.map((e) => e.stage));
  const stages = data.stages?.length
    ? data.stages
    : STAGES.map((stage) => ({ stage, completed: completed.has(stage) }));

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
      <Card className="p-5">
        <SectionTitle
          title="Case journey"
          subtitle={`${data.completed_stages} of ${data.total_stages} stages completed`}
          action={
            <Badge tone={data.progress_percentage === 100 ? "success" : "brand"}>
              {data.progress_percentage}%
            </Badge>
          }
        />

        <div className="mb-5">
          <ProgressBar
            value={data.progress_percentage}
            tone={data.progress_percentage === 100 ? "success" : "brand"}
          />
        </div>

        <div className="mb-5 flex flex-wrap gap-2 text-xs">
          <Badge tone="slate">Case {data.case_number}</Badge>
          <Badge tone="sky">Status: {data.status}</Badge>
          <Badge tone="violet">Stage: {data.current_stage}</Badge>
        </div>

        <ol className="space-y-0">
          {stages.map(({ stage, completed: isDone }, i) => {
            const isCurrent = stage === data.current_stage;
            return (
              <li key={stage} className="relative flex gap-3.5 pb-5 last:pb-0">
                {i < stages.length - 1 ? (
                  <span
                    className={`absolute left-[13px] top-7 h-full w-0.5 ${
                      isDone ? "bg-success-300" : "bg-slate-200"
                    }`}
                  />
                ) : null}
                <span
                  className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ring-2 ${
                    isDone
                      ? "bg-success-500 text-white ring-success-100"
                      : isCurrent
                        ? "bg-brand-600 text-white ring-brand-100"
                        : "bg-white text-slate-300 ring-slate-200"
                  }`}
                >
                  {isDone ? "✓" : STAGE_ICONS[stage]}
                </span>
                <div className="min-w-0 pt-0.5">
                  <p
                    className={`text-sm font-medium ${
                      isDone ? "text-slate-800" : isCurrent ? "text-brand-700" : "text-slate-400"
                    }`}
                  >
                    {stage}
                    {isCurrent ? (
                      <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                        Current
                      </span>
                    ) : null}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      <Card className="p-5">
        <SectionTitle
          title="Progress events"
          subtitle="See when the case moved to a new stage and who made the update."
        />
        {data.events.length === 0 ? (
          <EmptyState
            icon=""
            title="No events recorded"
            description="Stages are recorded as the story, consent, handoff and swarm move forward."
          />
        ) : (
          <ul className="space-y-3">
            {[...data.events]
              .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
              .map((e) => (
                <li key={e.id} className="rounded-xl border border-slate-200 p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={e.is_student_visible ? "success" : "amber"}>
                      {e.is_student_visible ? "Visible to student" : "Staff only"}
                    </Badge>
                    <span className="text-xs text-slate-400">{formatDate(e.created_at)}</span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-slate-800">{e.stage}</p>
                  <p className="mt-0.5 text-sm text-slate-600">{e.description}</p>
                </li>
              ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
