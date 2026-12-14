import { useState } from "react";
import { workflows } from "../../api/endpoints";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../context/ToastContext";
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  InfoBanner,
  Loading,
  Modal,
  SectionTitle,
  Spinner,
  StatusBadge,
} from "../../components/ui";
import { formatDate } from "../../lib/format";

function ReviewModal({ flag, onClose, onSaved }) {
  const { push } = useToast();
  const [status, setStatus] = useState("reviewed_by_human");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (notes.trim().length < 3) {
      setError("Review notes are required.");
      return;
    }
    setBusy(true);
    try {
      await workflows.reviewCrisisFlag(flag.id, { status, review_notes: notes.trim() });
      push("Crisis flag reviewed.", "success");
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!flag) return null;

  return (
    <Modal
      open={!!flag}
      onClose={onClose}
      title="Review crisis flag"
      subtitle="A human must always sign off on an automated keyword match."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="review-flag" disabled={busy} className="btn-primary">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Submit review
          </button>
        </>
      }
    >
      <form id="review-flag" onSubmit={submit} className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {error}
          </div>
        ) : null}

        <div className="rounded-xl border border-danger-200 bg-danger-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-danger-500">
            Matched keywords
          </p>
          <p className="mt-1.5 text-sm font-medium text-danger-800">{flag.matched_keywords}</p>
          <p className="mt-2 text-xs leading-relaxed text-danger-600/90">{flag.disclaimer}</p>
        </div>

        <Field label="Outcome">
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="reviewed_by_human">Reviewed — noted for follow-up</option>
            <option value="resolved">Resolved — no further action needed</option>
            <option value="pending_human_review">Keep pending further review</option>
          </select>
        </Field>

        <Field label="Review notes" hint="Required. What you checked and what happens next.">
          <textarea
            required
            minLength={3}
            rows={4}
            className="input resize-y"
            placeholder="e.g. Called student within the hour; safety plan confirmed."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

export default function CrisisTab({ caseData, user }) {
  const [reviewing, setReviewing] = useState(null);
  const q = useAsync(() => workflows.crisisFlags(caseData.id), [caseData.id]);
  const flags = q.data || [];

  const canReview = user?.role === "case_owner" || user?.role === "support_team";

  if (q.loading) return <Loading label="Loading crisis flags…" />;

  if (q.error && !q.notFound) {
    return (
      <div className="space-y-4">
        <ErrorBanner error={q.error} onRetry={q.reload} />
        <InfoBanner tone="slate">
          Crisis flags are only visible to case owners and support team members.
        </InfoBanner>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <InfoBanner tone="danger">
         <strong>Automated keyword detection is not a diagnosis.</strong> Every flag below must be
        reviewed by a human before it's considered resolved.
      </InfoBanner>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Crisis flags</h2>
          <p className="text-sm text-slate-500">
            Raised from story text, transcripts, summaries and timeline notes.
          </p>
        </div>
        <Badge tone={flags.some((f) => f.status === "pending_human_review") ? "danger" : "success"}>
          {flags.filter((f) => f.status === "pending_human_review").length} pending review
        </Badge>
      </div>

      {flags.length === 0 ? (
        <EmptyState
          icon=""
          title="No crisis flags"
          description="Nothing on this case has matched the configured crisis keywords."
        />
      ) : (
        <div className="space-y-4">
          {flags.map((f) => (
            <Card key={f.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge value={f.status} />
                    <Badge tone="slate">Source: {f.source_type}</Badge>
                    <span className="text-xs text-slate-400">
                      {formatDate(f.created_at)}
                    </span>
                  </div>

                  <div className="mt-3 rounded-xl border border-danger-200 bg-danger-50 p-3.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-danger-500">
                      Matched keywords
                    </p>
                    <p className="mt-1.5 text-sm font-medium text-danger-800">{f.matched_keywords}</p>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-500">{f.disclaimer}</p>

                  {f.review_notes ? (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Review notes
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-600">
                        {f.review_notes}
                      </p>
                      {f.reviewed_at ? (
                        <p className="mt-1.5 text-xs text-slate-400">
                          Reviewed {formatDate(f.reviewed_at)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {canReview && f.status === "pending_human_review" ? (
                  <button className="btn-primary shrink-0 py-2 text-xs" onClick={() => setReviewing(f)}>
                    Review flag
                  </button>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <SectionTitle title="What happens automatically" />
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["", "Scan", "Crisis keywords are matched against story, transcript, summary and note text."],
          ["", "Flag", "A crisis flag is raised and the case is marked as crisis-flagged."],
          ["", "Human review", "Case owners and support staff are notified to review within the hour."],
        ].map(([icon, title, desc]) => (
          <Card key={title} className="p-4">
            <span className="text-xl">{icon}</span>
            <p className="mt-2 text-sm font-semibold text-slate-800">{title}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
          </Card>
        ))}
      </div>

      <ReviewModal
        flag={reviewing}
        onClose={() => setReviewing(null)}
        onSaved={() => {
          setReviewing(null);
          q.reload();
        }}
      />
    </div>
  );
}
