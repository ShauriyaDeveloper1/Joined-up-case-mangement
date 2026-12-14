import { useState } from "react";
import { Link } from "react-router-dom";
import { cases as casesApi } from "../../api/endpoints";
import { useAsync } from "../../hooks/useAsync";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useCaseExtras, latestHandoffFor } from "../../hooks/useCaseExtras";
import { Card, EmptyState, ErrorBanner, Loading } from "../../components/ui";
import { DotPath, progressIndex } from "../../components/CaseRow";
import StoryTab from "../case/StoryTab";
import ConsentTab from "../case/ConsentTab";

function deptNameFor(extras, id) {
  return (extras?.departments || []).find((d) => d.id === id)?.name || "Your support team";
}

function plainStatus(c, handoff, dept) {
  if (c.status === "closed") return "Your case is closed. Nothing is needed from you.";
  if (!handoff) return "We're finding the right people for you.";
  if (handoff.status === "pending_student_confirmation")
    return `${dept} has an appointment slot ready. Confirm it when you can.`;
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
    <Card className="p-5">
      <h2 className="text-xl leading-snug text-ink">{c.title}</h2>
      <p className="mt-2 text-[15px] text-muted">
        {plainStatus(c, handoff, handoff ? deptName : "")}
      </p>
      <div className="mt-4">
        <DotPath index={progressIndex(c)} />
      </div>
      {action ? (
        <Link to={action.to} className="btn-primary mt-5">
          {action.label}
        </Link>
      ) : null}
    </Card>
  );
}

function CasePicker({ cases, value, onChange }) {
  if (cases.length <= 1) return null;
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-medium text-muted">Which case?</span>
      <select
        className="input max-w-md"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Select a case"
      >
        {cases.map((c) => (
          <option key={c.id} value={c.id}>
            {c.case_number} · {c.title}
          </option>
        ))}
      </select>
    </label>
  );
}

export function StudentProgress() {
  const casesQ = useAsync(() => casesApi.list(), []);
  const list = casesQ.data?.items || [];
  const extras = useCaseExtras(list);

  if (casesQ.loading) return <Loading label="Loading your progress…" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl tracking-tight text-ink">Your progress</h1>
          <p className="mt-1.5 text-muted">
            One card per case. We only show what you need to do next.
          </p>
        </div>
        <Link to="/cases?new=1" className="btn-primary">
          + New case
        </Link>
      </div>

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
        <div className="space-y-4">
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
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl tracking-tight text-ink">Tell us what's going on</h1>
        <p className="mt-2 text-muted">
          Take your time. Write it, record your voice, or record a video.
        </p>
        <div className="mt-4 rounded-[10px] border border-line bg-done/50 p-4 text-sm text-ink">
          Only the people you choose can see this. You can review the summary before it is shared.
        </div>
      </div>

      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />

      {casesQ.loading ? (
        <Loading label="Loading your cases…" />
      ) : list.length === 0 ? (
        <EmptyState
          title="No open case"
          description="Open a case first, then you can tell your story here."
          action={
            <Link to="/cases?new=1" className="btn-primary">
              Open a case
            </Link>
          }
        />
      ) : (
        <>
          <CasePicker cases={list} value={current?.id} onChange={setSelectedId} />
          {current ? (
            <section className="space-y-3">
              <h2 className="text-xl text-ink">{current.title}</h2>
              <StoryTab caseData={current} isStudent />
            </section>
          ) : null}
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
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl tracking-tight text-ink">Privacy and consent</h1>
        <p className="mt-2 text-muted">
          You decide which sections each department can see. You can change this any time.
        </p>
      </div>

      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />

      {casesQ.loading ? (
        <Loading label="Loading your consent records…" />
      ) : list.length === 0 ? (
        <EmptyState title="No cases yet" description="Consent settings appear here once you have a case." />
      ) : (
        <>
          <CasePicker cases={list} value={current?.id} onChange={setSelectedId} />
          {current ? (
            <section className="space-y-3">
              <h2 className="text-xl text-ink">{current.title}</h2>
              <ConsentTab caseData={current} user={user} isStudent />
            </section>
          ) : null}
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
    <Card className="p-5">
      <h2 className="text-xl leading-snug text-ink">{c.title}</h2>
      <p className="mt-1 text-sm text-muted">A quick check-in helps your case owner.</p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {[
            [true, "Things are okay"],
            [false, "Not really"],
          ].map(([value, label]) => (
            <button
              key={String(value)}
              type="button"
              onClick={() => setForm((f) => ({ ...f, feeling_better: value }))}
              className={`min-h-[44px] rounded-xl border px-4 text-sm font-medium transition ${
                form.feeling_better === value
                  ? "border-primary bg-done text-primary"
                  : "border-line text-muted hover:bg-paper"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-start gap-3 text-sm text-muted">
          <input
            type="checkbox"
            checked={form.needs_more_support}
            onChange={(e) => setForm((f) => ({ ...f, needs_more_support: e.target.checked }))}
            className="mt-0.5 h-4 w-4 rounded border-line text-primary focus:ring-primary"
          />
          I need more support right now
        </label>
        <textarea
          rows={3}
          className="input"
          placeholder="Anything you want your case owner to know? (optional)"
          value={form.notes}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
        />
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
      <div>
        <h1 className="text-3xl tracking-tight text-ink">Check-ins</h1>
        <p className="mt-1.5 text-muted">
          How are you doing? Your case owner sees this right away.
        </p>
      </div>

      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />

      {casesQ.loading ? (
        <Loading label="Loading your cases…" />
      ) : list.length === 0 ? (
        <EmptyState
          title="No open cases"
          description="Closed cases don't need a check-in. Open a new case if you need support again."
          action={
            <Link to="/cases?new=1" className="btn-primary">
              Open a case
            </Link>
          }
        />
      ) : (
        <>
          <CasePicker cases={list} value={current?.id} onChange={setSelectedId} />
          {current ? <CheckInCard key={current.id} c={current} onSaved={casesQ.reload} /> : null}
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
      <div>
        <h1 className="text-3xl tracking-tight text-ink">Help and support</h1>
        <p className="mt-2 text-muted">
          You don't have to wait for your case owner. These are people you can contact.
        </p>
      </div>
      <div className="space-y-3">
        {HELP.map(([title, detail], i) => (
          <Card
            key={title}
            className={`p-5 ${i === 0 ? "border-l-[3px] border-l-urgent" : ""}`}
          >
            <h2 className="text-xl text-ink">{title}</h2>
            <p className="mt-1 text-[15px] text-muted">{detail}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
