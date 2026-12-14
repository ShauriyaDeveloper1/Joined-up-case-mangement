import { useState } from "react";
import { cases as casesApi } from "../../api/endpoints";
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
  Toggle,
} from "../../components/ui";
import { formatDate, titleCase } from "../../lib/format";

const EVENT_ICONS = {
  case_created: "",
  case_updated: "",
  note: "",
  owner_changed: "",
  staff_assigned: "",
  check_in: "",
  story_uploaded: "",
  transcript_ready: "",
  summary_generated: "",
  summary_approved: "",
  summary_rejected: "",
  consent_granted: "",
  consent_withdrawn: "",
  handoff_created: "",
  handoff_accepted: "",
  handoff_rejected: "↩",
  handoff_escalated: "",
  swarm_created: "",
  case_closed: "",
};

export default function TimelineTab({ caseData, user, isStudent }) {
  const { push } = useToast();
  const q = useAsync(() => casesApi.timeline(caseData.id), [caseData.id]);
  const [form, setForm] = useState({ summary: "", details: "", is_internal: false });
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await casesApi.addNote(caseData.id, {
        summary: form.summary.trim(),
        details: form.details.trim() || null,
        is_internal: isStudent ? false : form.is_internal,
      });
      push("Note added to the timeline.", "success");
      setForm({ summary: "", details: "", is_internal: false });
      q.reload();
    } catch (err) {
      push(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  const events = q.data || [];

  return (
    <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
      <div>
        <SectionTitle
          title="Case timeline"
          subtitle={isStudent ? "Case updates in the order they happened." : "Case updates and staff notes in chronological order."}
        />

        {q.loading ? (
          <Loading label="Loading timeline…" />
        ) : q.error ? (
          <ErrorBanner error={q.error} onRetry={q.reload} />
        ) : events.length === 0 ? (
          <EmptyState icon="" title="Nothing on the timeline yet" description="Events appear here as the case progresses." />
        ) : (
          <ol className="relative ml-1 border-l border-slate-200 pl-6">
            {events.map((e) => (
              <li key={e.id} className="relative pb-6 last:pb-1">
                <span className="absolute -left-[31px] flex h-5 w-5 items-center justify-center rounded-full bg-white text-xs ring-2 ring-slate-200">
                  {EVENT_ICONS[e.event_type] || "•"}
                </span>

                <div
                  className={`rounded-xl border p-4 ${
                    e.is_internal
                      ? "border-amber-200 bg-amber-50/60"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-800">{e.summary}</p>
                    <Badge tone="slate">{titleCase(e.event_type)}</Badge>
                    {e.is_internal ? (
                      <Badge tone="amber" className="bg-amber-100 text-amber-800 ring-amber-300">
                        Internal
                      </Badge>
                    ) : null}
                  </div>
                  {e.details ? (
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                      {e.details}
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-slate-400">{formatDate(e.created_at)}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div>
        <SectionTitle title="Add a case note" subtitle="Notes are checked for safeguarding keywords." />
        <Card className="p-5">
          <form onSubmit={submit} className="space-y-4">
            <Field label="Summary" hint="Short headline, 2–500 characters.">
              <input
                required
                minLength={2}
                maxLength={500}
                className="input"
                placeholder="e.g. Spoke with student about deadline extensions"
                value={form.summary}
                onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
              />
            </Field>

            <Field label="Details">
              <textarea
                rows={5}
                className="input resize-y"
                placeholder="What happened, what was agreed, what's next…"
                value={form.details}
                onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))}
              />
            </Field>

            {!isStudent ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <Toggle
                  checked={form.is_internal}
                  onChange={(v) => setForm((f) => ({ ...f, is_internal: v }))}
                  label="Internal staff note (hidden from the student)"
                />
              </div>
            ) : null}

            <button disabled={busy} className="btn-primary w-full">
              {busy ? <Spinner className="h-4 w-4" /> : null}
              Add to timeline
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}
