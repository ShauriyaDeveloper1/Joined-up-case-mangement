import { useEffect, useMemo, useState } from "react";
import { DotPath, progressIndex, STEPS } from "../components/CaseRow";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { cases as casesApi, consent as consentApi, users as usersApi, workflows } from "../api/endpoints";
import { useAsync } from "../hooks/useAsync";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  Badge,
  Card,
  ErrorBanner,
  Field,
  Loading,
  Modal,
  SectionTitle,
  Spinner,
  StatusBadge,
  Tabs,
} from "../components/ui";
import { formatDate, relativeTime, titleCase } from "../lib/format";
import OverviewTab from "./case/OverviewTab";
import TimelineTab from "./case/TimelineTab";
import StoryTab from "./case/StoryTab";
import ConsentTab from "./case/ConsentTab";
import HandoffTab from "./case/HandoffTab";
import SwarmTab from "./case/SwarmTab";
import ProgressTab from "./case/ProgressTab";
import CrisisTab from "./case/CrisisTab";

function EditCaseModal({ open, onClose, caseData, onSaved }) {
  const { push } = useToast();
  const [form, setForm] = useState({
    title: caseData?.title || "",
    description: caseData?.description || "",
    category: caseData?.category || "general",
    priority: caseData?.priority || "medium",
    status: caseData?.status || "open",
    follow_up_date: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [priorityConfirmed, setPriorityConfirmed] = useState(false);
  const needsPriorityConfirm =
    form.priority !== (caseData?.priority || "medium") &&
    ["high", "urgent"].includes(form.priority);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (needsPriorityConfirm && !priorityConfirmed) {
      setError("Please confirm the priority change before saving.");
      return;
    }
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      category: form.category,
      priority: form.priority,
      status: form.status,
    };
    if (form.follow_up_date) payload.follow_up_date = new Date(form.follow_up_date).toISOString();
    setBusy(true);
    try {
      await casesApi.update(caseData.id, payload);
      push("Case updated.", "success");
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit case"
      subtitle={caseData?.case_number}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="edit-case"
            disabled={busy || (needsPriorityConfirm && !priorityConfirmed)}
            className="btn-primary"
          >
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Save changes
          </button>
        </>
      }
    >
      <form id="edit-case" onSubmit={submit} className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {error}
          </div>
        ) : null}
        <Field label="Title">
          <input required minLength={3} className="input" value={form.title} onChange={set("title")} />
        </Field>
        <Field label="Description">
          <textarea
            rows={4}
            className="input resize-y"
            value={form.description || ""}
            onChange={set("description")}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Category">
            <input className="input" value={form.category} onChange={set("category")} />
          </Field>
          <Field label="Priority">
            <select
              className="input"
              value={form.priority}
              onChange={(e) => {
                setForm((f) => ({ ...f, priority: e.target.value }));
                setPriorityConfirmed(false);
              }}
            >
              {["low", "medium", "high", "urgent"].map((p) => (
                <option key={p} value={p}>
                  {titleCase(p)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select className="input" value={form.status} onChange={set("status")}>
              {["open", "in_progress", "waiting_student", "closed"].map((s) => (
                <option key={s} value={s}>
                  {titleCase(s)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {needsPriorityConfirm ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800">
            <input
              type="checkbox"
              checked={priorityConfirmed}
              onChange={(e) => setPriorityConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
            />
            <span>
              Priority changes to{" "}
              <strong className="font-semibold">{titleCase(form.priority)}</strong> need a human
              to confirm them. I've reviewed this case and the new priority is correct.
            </span>
          </label>
        ) : null}
        <Field label="Follow-up date" hint="Optional.">
          <input
            type="datetime-local"
            className="input"
            value={form.follow_up_date}
            onChange={set("follow_up_date")}
          />
        </Field>
      </form>
    </Modal>
  );
}

function AssignModal({ open, onClose, caseData, onSaved }) {
  const { push } = useToast();
  const [form, setForm] = useState({ new_owner_id: "", support_user_id: "", department_id: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const ownersQ = useAsync(() => usersApi.list({ role: "case_owner" }), [open], { enabled: open });
  const staffQ = useAsync(() => usersApi.list(), [open], { enabled: open });
  const deptsQ = useAsync(() => workflows.departments(), [open], { enabled: open });

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(null);
    const payload = {};
    if (form.new_owner_id) payload.new_owner_id = form.new_owner_id;
    if (form.support_user_id) {
      payload.support_user_id = form.support_user_id;
      if (form.department_id) payload.department_id = form.department_id;
    }
    if (form.reason.trim()) payload.reason = form.reason.trim();
    if (!payload.new_owner_id && !payload.support_user_id) {
      setError("Choose at least a new owner or a support staff member.");
      return;
    }
    setBusy(true);
    try {
      await casesApi.assign(caseData.id, payload);
      push("Case assignment updated.", "success");
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign people to this case"
      subtitle="Ownership changes are recorded in the case timeline."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="assign-case" disabled={busy} className="btn-primary">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Assign
          </button>
        </>
      }
    >
      <form id="assign-case" onSubmit={submit} className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {error}
          </div>
        ) : null}

        <Field label="New primary case owner" hint="Only case owners can hold primary ownership.">
          <select className="input" value={form.new_owner_id} onChange={set("new_owner_id")}>
            <option value="">Leave unchanged</option>
            {(ownersQ.data || []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} — {u.email}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Add support staff">
          <select className="input" value={form.support_user_id} onChange={set("support_user_id")}>
            <option value="">No additional staff</option>
            {(staffQ.data || [])
              .filter((u) => u.role !== "student" && u.id !== caseData?.student_id)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({titleCase(u.role)})
                </option>
              ))}
          </select>
        </Field>

        <Field label="Department">
          <select className="input" value={form.department_id} onChange={set("department_id")}>
            <option value="">Auto / none</option>
            {(deptsQ.data || []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
        </Field>

        <Field label="Reason">
          <input
            className="input"
            placeholder="e.g. Escalating to counselling after second check-in"
            value={form.reason}
            onChange={set("reason")}
          />
        </Field>
      </form>
    </Modal>
  );
}

function CloseCaseModal({ open, onClose, caseData, onSaved }) {
  const { push } = useToast();
  const [reason, setReason] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    const payload = { closure_reason: reason.trim() };
    if (followUp) payload.follow_up_date = new Date(followUp).toISOString();
    setBusy(true);
    try {
      await casesApi.close(caseData.id, payload);
      push("Case closed.", "success");
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Close this case"
      subtitle="Closing records a final timeline entry and completes the journey."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="close-case" disabled={busy} className="btn-danger">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Close case
          </button>
        </>
      }
    >
      <form id="close-case" onSubmit={submit} className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {error}
          </div>
        ) : null}
        <Field label="Closure reason" hint="Minimum 3 characters.">
          <textarea
            required
            minLength={3}
            rows={4}
            className="input resize-y"
            placeholder="What was resolved, and what should happen next?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <Field label="Follow-up date" hint="Optional check-in date after closing.">
          <input
            type="datetime-local"
            className="input"
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

function nextStepFor(caseData, activeConsent) {
  if (caseData.status === "closed") {
    return {
      title: "Your case is closed.",
      body: "Nothing is needed from you right now. We'll check in soon.",
    };
  }
  if (!activeConsent) {
    return {
      title: "Next: choose who can see your summary",
      body: "Nothing is shared with support teams until you grant consent.",
      action: { label: "Open Privacy and consent", tab: "consent" },
    };
  }
  if (
    ["Handoff Initiated", "Handoff Accepted", "Support Underway", "Swarm Active"].includes(
      caseData.current_stage,
    )
  ) {
    return {
      title: "Your support team is reviewing your request",
      body: "You'll see an update here as soon as a team accepts.",
      action: { label: "See your progress", tab: "progress" },
    };
  }
  return {
    title: "Next: review your summary",
    body: "Check what will be shared before anyone sees it.",
    action: { label: "Open Your story", tab: "story" },
  };
}

function NextStepCard({ step, onOpen }) {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Next step</p>
        <p className="mt-1 text-[15px] font-medium text-ink">{step.title}</p>
        <p className="mt-0.5 text-sm text-muted">{step.body}</p>
      </div>
      {step.action ? (
        step.action.href ? (
          <Link to={step.action.href} className="btn-primary">
            {step.action.label}
          </Link>
        ) : (
          <button className="btn-primary" onClick={() => onOpen(step.action.tab)}>
            {step.action.label}
          </button>
        )
      ) : null}
    </Card>
  );
}

function LockedStory({ onRefresh }) {
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-paper text-muted">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="4" y="10" width="16" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 118 0v3" />
        </svg>
      </span>
      <p className="text-[15px] font-medium text-ink">
        Summary hidden until the student grants consent.
      </p>
      <p className="max-w-md text-sm text-muted">
        The story, transcript and summary stay private until the student shares them with your
        team.
      </p>
      <button className="btn-secondary" onClick={onRefresh}>
        Check again
      </button>
    </Card>
  );
}

export default function CaseDetail() {
  const { caseId } = useParams();
  const { user, isStudent, isCaseOwner, isSupport, isReferrer } = useAuth();
  const { push } = useToast();
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get("tab") || "overview");
  const [editing, setEditing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [closing, setClosing] = useState(false);

  const caseQ = useAsync(() => casesApi.get(caseId), [caseId]);
  const caseData = caseQ.data;
  const consentQ = useAsync(() => consentApi.list(caseId), [caseId]);
  const activeConsent = (consentQ.data || []).find((c) => c.status === "active") || null;

  const refreshCase = () => caseQ.reload();

  // Consent can change while this page is open (the student grants or withdraws
  // in another tab), so refresh on focus and poll instead of requiring a reload.
  useEffect(() => {
    const id = setInterval(() => consentQ.reload(), 10000);
    const onFocus = () => consentQ.reload();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [consentQ.reload]);

  useEffect(() => {
    consentQ.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const tabs = useMemo(() => {
    const base = [
      { key: "overview", label: "Overview" },
      { key: "timeline", label: "Timeline" },
      { key: "story", label: isStudent ? "My story" : "Story summary" },
      { key: "consent", label: isStudent ? "Privacy and consent" : "Consent and access" },
      { key: "handoffs", label: "Handoffs" },
      { key: "swarm", label: "Swarm" },
      { key: "progress", label: "Progress" },
    ];
    if (["case_owner", "support_team", "system"].includes(user?.role)) {
      base.push({ key: "crisis", label: "Crisis flags" });
    }
    // Students keep Handoffs (that is where they confirm their appointment) but
    // never see the swarm room or crisis flags.
    return isStudent ? base.filter((t) => !["swarm", "crisis"].includes(t.key)) : base;
  }, [user?.role, isStudent]);

  if (caseQ.loading) return <Loading label="Loading case…" />;

  if (caseQ.error && !caseData) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <ErrorBanner error={caseQ.error} onRetry={caseQ.reload} />
        <Link to="/cases" className="btn-secondary">
          ← Back to cases
        </Link>
      </div>
    );
  }

  const canEdit = !isStudent;
  const canAssign = isCaseOwner;
  const canClose = isCaseOwner || isSupport;

  return (
    <div className="space-y-5">
      <ErrorBanner error={caseQ.error} onRetry={caseQ.reload} />

      {/* Header */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/cases" className="text-xs font-semibold text-slate-400 hover:text-brand-600">
                ← All cases
              </Link>
              <span className="font-mono text-xs font-bold text-slate-500">
                {caseData.case_number}
              </span>
              <StatusBadge value={caseData.status} />
              {!isStudent ? (
                <>
                  <StatusBadge value={caseData.priority} />
                  <Badge tone="violet">{caseData.category}</Badge>
                </>
              ) : null}
              <Badge tone={activeConsent ? "success" : "slate"}>
                Consent {activeConsent ? "active" : "not granted"}
              </Badge>
              {caseData.is_crisis_flagged ? <Badge tone="danger"> Crisis flagged</Badge> : null}
            </div>

            <h1 className="mt-3 text-3xl leading-tight tracking-tight text-ink sm:text-4xl">
              {caseData.title}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">
              {caseData.description || "No description provided."}
            </p>

            <div className="mt-3.5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
              {isStudent ? (
                <span className="flex items-center gap-2.5">
                  <span className="font-medium text-muted">Your progress</span>
                  <DotPath index={progressIndex(caseData)} />
                  <span className="font-medium text-ink">{STEPS[progressIndex(caseData)]}</span>
                </span>
              ) : (
                <span>
                  Stage: <strong className="font-semibold text-slate-600">{titleCase(caseData.current_stage)}</strong>
                </span>
              )}
              <span>
                Opened: <strong className="font-semibold text-slate-600">{formatDate(caseData.created_at)}</strong>
              </span>
              <span>
                Updated: <strong className="font-semibold text-slate-600">{relativeTime(caseData.updated_at)}</strong>
              </span>
              {caseData.follow_up_date ? (
                <span>
                  Follow-up:{" "}
                  <strong className="font-semibold text-amber-600">
                    {formatDate(caseData.follow_up_date)}
                  </strong>
                </span>
              ) : null}
              {caseData.closed_at ? (
                <span>
                  Closed:{" "}
                  <strong className="font-semibold text-slate-600">{formatDate(caseData.closed_at)}</strong>
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {canEdit ? (
              <button className="btn-secondary py-2 text-xs" onClick={() => setEditing(true)}>
                Edit case
              </button>
            ) : null}
            {canAssign ? (
              <button className="btn-secondary py-2 text-xs" onClick={() => setAssigning(true)}>
                Assign owner
              </button>
            ) : null}
            {canClose && caseData.status !== "closed" ? (
              <button className="btn-danger py-2 text-xs" onClick={() => setClosing(true)}>
                Close case
              </button>
            ) : null}
          </div>
        </div>
      </Card>

      {isStudent ? (
        <NextStepCard step={nextStepFor(caseData, activeConsent)} onOpen={setTab} />
      ) : null}

      {/* Tabs */}
      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      <div key={`${caseData.id}:${tab}`}>
        {tab === "overview" && (
          <OverviewTab
            caseData={caseData}
            refreshCase={refreshCase}
            user={user}
            isStudent={isStudent}
            isReferrer={isReferrer}
          />
        )}
        {tab === "timeline" && (
          <TimelineTab caseData={caseData} user={user} isStudent={isStudent} />
        )}
        {tab === "story" &&
          (isStudent || activeConsent ? (
            <StoryTab caseData={caseData} isStudent={isStudent} role={user?.role} />
          ) : (
            <LockedStory onRefresh={consentQ.reload} />
          ))}
        {tab === "consent" && (
          <ConsentTab caseData={caseData} user={user} isStudent={isStudent} />
        )}
        {tab === "handoffs" && (
          <HandoffTab
            caseData={caseData}
            refreshCase={refreshCase}
            isStudent={isStudent}
            isCaseOwner={isCaseOwner}
            isSupport={isSupport}
          />
        )}
        {tab === "swarm" && (
          <SwarmTab
            caseData={caseData}
            user={user}
            isStudent={isStudent}
            isCaseOwner={isCaseOwner}
            isSupport={isSupport}
          />
        )}
        {tab === "progress" && <ProgressTab caseData={caseData} />}
        {tab === "crisis" && <CrisisTab caseData={caseData} user={user} />}
      </div>

      <EditCaseModal
        open={editing}
        onClose={() => setEditing(false)}
        caseData={caseData}
        onSaved={() => {
          setEditing(false);
          refreshCase();
          push("Case saved.", "success");
        }}
      />
      <AssignModal
        open={assigning}
        onClose={() => setAssigning(false)}
        caseData={caseData}
        onSaved={() => {
          setAssigning(false);
          refreshCase();
        }}
      />
      <CloseCaseModal
        open={closing}
        onClose={() => setClosing(false)}
        caseData={caseData}
        onSaved={() => {
          setClosing(false);
          refreshCase();
        }}
      />
    </div>
  );
}
