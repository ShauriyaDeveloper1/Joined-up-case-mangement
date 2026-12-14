import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { cases as casesApi, users as usersApi } from "../api/endpoints";
import CaseRow from "../components/CaseRow";
import { useCaseExtras, latestHandoffFor, teamNamesFor } from "../hooks/useCaseExtras";
import { useAsync } from "../hooks/useAsync";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Loading,
  Modal,
  SectionTitle,
  StatusBadge,
  Spinner,
} from "../components/ui";
import { relativeTime } from "../lib/format";

const CATEGORIES = [
  "general",
  "academic",
  "wellbeing",
  "financial",
  "accommodation",
  "personal",
  "conduct",
  "other",
];

const PRIORITIES = ["low", "medium", "high", "urgent"];
const STATUSES = ["open", "in_progress", "waiting_student", "closed"];

function CreateCaseModal({ open, onClose, onCreated }) {
  const { user, isStudent } = useAuth();
  const { push } = useToast();
  const isReferrer = user?.role === "referrer";

  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "general",
    priority: "medium",
    initial_note: "",
    student_id: "",
    student_consent_confirmed: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const studentsQ = useAsync(
    () => (isStudent ? Promise.resolve([]) : usersApi.list({ role: "student" })),
    [isStudent, open],
    { enabled: open && !isStudent },
  );

  const set = (k) => (e) =>
    setForm((f) => ({
      ...f,
      [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value,
    }));

  async function submit(e) {
    e.preventDefault();
    setError(null);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      category: form.category,
      priority: form.priority,
      initial_note: form.initial_note.trim() || null,
    };
    if (!isStudent) {
      payload.student_id = form.student_id;
      payload.student_consent_confirmed = form.student_consent_confirmed;
    }
    setBusy(true);
    try {
      const created = await casesApi.create(payload);
      push(`Case ${created.case_number} created.`, "success");
      onCreated(created);
      setForm((f) => ({ ...f, title: "", description: "", initial_note: "" }));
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
      title="Open a new case"
      subtitle="Cases are the container for a student's story, consent, handoffs and swarm."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="create-case-form" disabled={busy} className="btn-primary">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Create case
          </button>
        </>
      }
    >
      <form id="create-case-form" onSubmit={submit} className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {error}
          </div>
        ) : null}

        <Field label="Title" hint="A short, specific summary of what's going on.">
          <input
            required
            minLength={3}
            maxLength={255}
            className="input"
            placeholder="e.g. Struggling to keep up with coursework"
            value={form.title}
            onChange={set("title")}
          />
        </Field>

        {!isStudent ? (
          <Field
            label="Student"
            hint={
              isReferrer
                ? "Referrals require the student's consent to be confirmed."
                : "Select the student this case belongs to."
            }
          >
            <select
              required
              className="input"
              value={form.student_id}
              onChange={set("student_id")}
            >
              <option value="">
                {studentsQ.loading ? "Loading students…" : "Choose a student…"}
              </option>
              {(studentsQ.data || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} — {s.email}
                </option>
              ))}
            </select>
          </Field>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <select className="input" value={form.category} onChange={set("category")}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c} className="capitalize">
                  {c[0].toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Priority">
            <select className="input" value={form.priority} onChange={set("priority")}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p} className="capitalize">
                  {p[0].toUpperCase() + p.slice(1)}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Description">
          <textarea
            rows={4}
            className="input resize-y"
            placeholder={
              isStudent
                ? "What's going on? A few sentences is enough — only the people you consent to will see it."
                : "What should the support team know? The student will see this."
            }
            value={form.description}
            onChange={set("description")}
          />
        </Field>

        {!isStudent ? (
          <Field label="Opening note" hint="Optional. Staff-only context added to the timeline.">
            <textarea
              rows={2}
              className="input resize-y"
              placeholder="Internal note…"
              value={form.initial_note}
              onChange={set("initial_note")}
            />
          </Field>
        ) : null}

        {!isStudent ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <input
              type="checkbox"
              required={isReferrer}
              checked={form.student_consent_confirmed}
              onChange={set("student_consent_confirmed")}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span className="text-sm text-slate-600">
              The student has consented to this case being opened on their behalf.
              {isReferrer ? (
                <strong className="ml-1 font-semibold text-danger-600">Required for referrals.</strong>
              ) : null}
            </span>
          </label>
        ) : null}
      </form>
    </Modal>
  );
}

export default function Cases() {
  const { isStudent, isSupport } = useAuth();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(params.get("new") === "1");

  const closeCreate = () => {
    setCreating(false);
    if (params.get("new")) {
      const next = new URLSearchParams(params);
      next.delete("new");
      setParams(next, { replace: true });
    }
  };

  const q = useAsync(() => casesApi.list(), []);
  const items = q.data?.items || [];
  const usersQ = useAsync(() => usersApi.list().catch(() => []), []);
  const extras = useCaseExtras(items);
  const names = useMemo(() => {
    const map = {};
    for (const u of usersQ.data || []) map[u.id] = u.full_name;
    return map;
  }, [usersQ.data]);
  const nameOf = (id) => names[id] || "Student";

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((c) => {
      if (status && c.status !== status) return false;
      if (priority && c.priority !== priority) return false;
      if (!term) return true;
      return (
        c.title.toLowerCase().includes(term) ||
        c.case_number.toLowerCase().includes(term) ||
        (c.description || "").toLowerCase().includes(term)
      );
    });
  }, [items, search, status, priority]);

  const canCreate = !isSupport;

  return (
    <div className="space-y-5">
      <ErrorBanner error={q.error} onRetry={q.reload} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            {isStudent ? "My cases" : "Case queue"}
          </h2>
          <p className="text-sm text-slate-500">
            {items.length} case{items.length === 1 ? "" : "s"} · {filtered.length} shown
          </p>
        </div>
        {canCreate ? (
          <button className="btn-primary" onClick={() => setCreating(true)}>
            + New case
          </button>
        ) : null}
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-3.5">
        <input
          className="input max-w-xs flex-1"
          placeholder="Search by title, case number or description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s} className="capitalize">
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
        <select
          className="input w-auto"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
        >
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p} className="capitalize">
              {p}
            </option>
          ))}
        </select>
        {search || status || priority ? (
          <button
            className="btn-ghost"
            onClick={() => {
              setSearch("");
              setStatus("");
              setPriority("");
            }}
          >
            Clear
          </button>
        ) : null}
      </Card>

      {q.loading ? (
        <Loading label="Loading cases…" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon=""
          title={items.length === 0 ? "No cases yet" : "No cases match those filters"}
          description={
            items.length === 0
              ? isStudent
                ? "Cases appear here once your story has been submitted."
                : "Open a case to start joined-up support for a student."
              : "Try widening your search or clearing the filters."
          }
          action={
            canCreate && items.length === 0 ? (
              <button className="btn-primary" onClick={() => setCreating(true)}>
                + New case
              </button>
            ) : null
          }
        />
      ) : (
        <Card className="p-1">
          {filtered.map((c) => (
            <CaseRow
              key={c.id}
              c={c}
              studentName={nameOf(c.student_id)}
              teamNames={teamNamesFor(extras.data, c.id)}
              handoff={latestHandoffFor(extras.data, c.id)}
            />
          ))}
        </Card>
      )}

      <CreateCaseModal
        open={creating}
        onClose={closeCreate}
        onCreated={() => {
          closeCreate();
          q.reload();
        }}
      />
    </div>
  );
}
