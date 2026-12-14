import { useState } from "react";
import { Link } from "react-router-dom";
import { cases as casesApi } from "../../api/endpoints";
import { useAsync } from "../../hooks/useAsync";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useCaseExtras, latestHandoffFor } from "../../hooks/useCaseExtras";
import { Card, EmptyState, ErrorBanner, InfoBanner, Loading, PageHeader, SectionTitle, StatusBadge } from "../../components/ui";
import { DotPath, progressIndex } from "../../components/CaseRow";
import StoryTab from "../case/StoryTab";
import ConsentTab from "../case/ConsentTab";

function deptNameFor(extras, id) {
  return (extras?.departments || []).find((d) => d.id === id)?.name || "Your support team";
}

function plainStatus(c, handoff, dept) {
  if (c.status === "closed") return "This case is closed. No action is required.";
  if (!handoff) return "Your case is awaiting a referral to a support team.";
  if (handoff.status === "pending_student_confirmation")
    return `${dept} has offered an appointment. Confirm the time to continue.`;
  if (handoff.status === "pending_acceptance") return `${dept} is reviewing your request.`;
  if (handoff.status === "escalated")
    return `Your request to ${dept} is with your case owner now.`;
  if (handoff.status === "accepted") return `${dept} accepted your referral. Support is under way.`;
  return "Your case is moving forward.";
}

function nextAction(c, handoff) {
  if (c.status === "closed") return null;
  if (!handoff) return { label: "Tell your story", to: `/cases/${c.id}?tab=story` };
  if (handoff.status === "pending_student_confirmation")
    return { label: "Confirm your appointment", to: `/cases/${c.id}?tab=handoffs` };
  if (handoff.status === "accepted")
    return { label: "See your support plan", to: `/cases/${c.id}?tab=swarm` };
  return null;
}

function StudentCaseCard({ c, handoff, deptName }) {
  const action = nextAction(c, handoff);
  return (
    <Card className="flex flex-col p-5 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted">{c.case_number}</span>
        <StatusBadge value={c.status} />
      </div>
      <h2 className="text-2xl leading-snug text-ink">{c.title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">
        {plainStatus(c, handoff, handoff ? deptName : "")}
      </p>
      <div className="mt-4 border-t border-line pt-4">
        <DotPath index={progressIndex(c)} />
      </div>
      {action ? (
        <Link to={action.to} className="btn-secondary mt-4 self-start">
          {action.label}
        </Link>
      ) : null}
    </Card>
  );
}

function CaseContext({ cases, current, onChange }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-paper px-4 py-3.5 sm:px-5">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span>Current case</span><span className="font-mono">{current.case_number}</span>
        </p>
        <p className="mt-1 font-semibold text-ink">{current.title}</p>
      </div>
      {cases.length > 1 && (
        <label className="w-full min-w-0 sm:w-64">
          <span className="sr-only">Switch case</span>
          <select className="input" value={current.id} onChange={(e) => onChange(e.target.value)}>
            {cases.map((c) => (<option key={c.id} value={c.id}>{c.case_number} · {c.title}</option>))}
          </select>
        </label>
      )}
    </div>
  );
}

export function StudentProgress() {
  const casesQ = useAsync(() => casesApi.list(), []);
  const list = casesQ.data?.items || [];
  const extras = useCaseExtras(list);

  if (casesQ.loading) return <Loading label="Loading your progress…" />;

  return (
    <div className="space-y-6">
      <PageHeader title="My progress" description="Track your support cases and see when you have a next step."
        action={<Link to="/cases?new=1" className="btn-primary">Start a new case</Link>}
      />

      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />

      {list.length === 0 ? (
        <EmptyState
          title="No cases yet"
          description="When you open a case, your progress will appear here."
          action={
            <Link to="/cases?new=1" className="btn-primary">
              Open a case
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((c) => (
            <StudentCaseCard
              key={c.id}
              c={c}
              handoff={latestHandoffFor(extras.data, c.id)}
              deptName={(id) => deptNameFor(extras.data, id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function MyStory() {
  const casesQ = useAsync(() => casesApi.list(), []);
  const list = (casesQ.data?.items || []).filter((c) => c.status !== "closed");
  const [selectedId, setSelectedId] = useState(null);
  const current = list.find((c) => c.id === selectedId) || list[0] || null;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader title="My story" description="Share what’s happening and what support would help. You can write, record, or upload your story." />

      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />

      {casesQ.loading ? (
        <Loading label="Loading your cases…" />
      ) : list.length === 0 ? (
        <EmptyState
          title="No open case"
          description="Start a support case to add your story and review its summary."
          action={
            <Link to="/cases?new=1" className="btn-primary">
              Open a case
            </Link>
          }
        />
      ) : (
        <>
          <CaseContext cases={list} current={current} onChange={setSelectedId} />
          <InfoBanner>
            <strong>Before sharing:</strong> Review and approve your summary, then manage which departments can access it in{" "}
            <Link to={`/cases/${current.id}?tab=consent`} className="font-semibold underline underline-offset-2">Privacy and consent</Link>.
          </InfoBanner>
          <StoryTab key={current.id} caseData={current} isStudent />
        </>
      )}
    </div>
  );
}

export function Privacy() {
  const { user } = useAuth();
  const casesQ = useAsync(() => casesApi.list(), []);
  const list = casesQ.data?.items || [];
  const [selectedId, setSelectedId] = useState(null);
  const current = list.find((c) => c.id === selectedId) || list[0] || null;

  return (
    <div className="space-y-6">
      <PageHeader title="Privacy and consent" description="Choose what each department can access and review who has viewed your case information." />

      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />

      {casesQ.loading ? (
        <Loading label="Loading your consent records…" />
      ) : list.length === 0 ? (
        <EmptyState title="No cases yet" description="Consent settings appear here once you have a case." />
      ) : (
        <>
          <CaseContext cases={list} current={current} onChange={setSelectedId} />
          <ConsentTab key={current.id} caseData={current} user={user} isStudent />
        </>
      )}
    </div>
  );
}

function CheckInCard({ c, onSaved }) {
  const { push } = useToast();
  const [form, setForm] = useState({ feeling_better: true, needs_more_support: false, notes: "" });
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await casesApi.checkIn(c.id, form);
      push("Check-in sent.", "success");
      setForm({ feeling_better: true, needs_more_support: false, notes: "" });
      onSaved();
    } catch (err) {
      push(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="max-w-3xl p-5 sm:p-6">
      <SectionTitle title="Send a check-in" subtitle="Your case owner can use this update to plan your next steps." />
      <form onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">How are things going?</legend>
          <div className="flex flex-wrap gap-2">
            {[
              [true, "Things are improving"],
              [false, "I’m still having difficulty"],
            ].map(([value, label]) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={form.feeling_better === value}
                onClick={() => setForm((f) => ({ ...f, feeling_better: value }))}
                className={`min-h-[44px] rounded-xl border px-4 text-sm font-medium transition ${
                  form.feeling_better === value
                    ? "border-primary bg-primary-50 text-primary"
                    : "border-line text-muted hover:bg-paper"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex items-start gap-3 text-sm text-muted">
          <input
            type="checkbox"
            checked={form.needs_more_support}
            onChange={(e) => setForm((f) => ({ ...f, needs_more_support: e.target.checked }))}
            className="mt-0.5 h-4 w-4 rounded border-line text-primary focus:ring-primary"
          />
          I need more support right now
        </label>
        <label className="block">
          <span className="label">Additional details (optional)</span>
          <textarea rows={3} className="input" value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          />
        </label>
        <button className="btn-primary" disabled={busy}>
          Send check-in
        </button>
      </form>
    </Card>
  );
}

export function CheckIns() {
  const casesQ = useAsync(() => casesApi.list(), []);
  // Closed cases don't need a check-in.
  const list = (casesQ.data?.items || []).filter((c) => c.status !== "closed");
  const [selectedId, setSelectedId] = useState(null);
  const current = list.find((c) => c.id === selectedId) || list[0] || null;

  return (
    <div className="space-y-6">
      <PageHeader title="Check-ins" description="Let your case owner know how you’re doing or whether you need more support." />

      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />

      {casesQ.loading ? (
        <Loading label="Loading your cases…" />
      ) : list.length === 0 ? (
        <EmptyState
          title="No open cases"
          description="Start a new case if you’d like to ask for support again."
          action={
            <Link to="/cases?new=1" className="btn-primary">
              Open a case
            </Link>
          }
        />
      ) : (
        <>
          <CaseContext cases={list} current={current} onChange={setSelectedId} />
          <CheckInCard key={current.id} c={current} onSaved={casesQ.reload} />
        </>
      )}
    </div>
  );
}

const HELP = [
  ["If you are in immediate danger", "Call 112 (or 911 in the US), or your local emergency number."],
  ["Counselling and wellbeing", "counselling@onestory.edu · weekdays 9am–5pm"],
  ["Campus safety (24/7)", "safety@onestory.edu · +1 (555) 010-0199"],
  ["Financial aid", "finaid@onestory.edu"],
  ["Accommodation services", "housing@onestory.edu"],
];

export function Help() {
  return (
    <div className="space-y-6">
      <PageHeader title="Help and support" description="Find contact details for campus services and urgent assistance." />
      <div className="grid gap-4 md:grid-cols-2">
        {HELP.map(([title, detail], i) => (
          <Card
            key={title}
            className={`p-5 ${i === 0 ? "border-l-[3px] border-l-urgent md:col-span-2" : ""}`}
          >
            <h2 className="font-sans text-base font-semibold text-ink">{title}</h2>
            <p className="mt-1 text-[15px] text-muted">{detail}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
