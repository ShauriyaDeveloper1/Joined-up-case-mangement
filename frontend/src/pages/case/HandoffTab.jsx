import { useState } from "react";
import { handoffs as handoffApi, workflows } from "../../api/endpoints";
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
import { formatDate, timeUntil, titleCase } from "../../lib/format";

function CreateHandoffModal({ open, onClose, caseId, departments, onCreated }) {
  const { push } = useToast();
  const [form, setForm] = useState({
    receiving_department_id: "",
    reason: "",
    slot_start: "",
    slot_end: "",
    location_or_link: "",
    deadline_hours: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(null);
    const payload = {
      receiving_department_id: form.receiving_department_id,
      reason: form.reason.trim(),
    };
    if (form.slot_start) payload.slot_start = new Date(form.slot_start).toISOString();
    if (form.slot_end) payload.slot_end = new Date(form.slot_end).toISOString();
    if (form.location_or_link.trim()) payload.location_or_link = form.location_or_link.trim();
    if (form.deadline_hours) payload.deadline_hours = Number(form.deadline_hours);

    setBusy(true);
    try {
      const created = await handoffApi.create(caseId, payload);
      push("Handoff proposed — the student now confirms the slot.", "success");
      onCreated(created);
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
      title="Propose a warm handoff"
      subtitle="Handoffs carry an approved summary snapshot so the receiving team starts informed."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="create-handoff" disabled={busy} className="btn-primary">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Propose handoff
          </button>
        </>
      }
    >
      <form id="create-handoff" onSubmit={submit} className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {error}
          </div>
        ) : null}

        <Field label="Receiving department">
          <select
            required
            className="input"
            value={form.receiving_department_id}
            onChange={set("receiving_department_id")}
          >
            <option value="">Choose a department…</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
        </Field>

        <Field label="Reason" hint="Minimum 3 characters. Shared with the receiving team.">
          <textarea
            required
            minLength={3}
            rows={3}
            className="input resize-y"
            placeholder="e.g. Ongoing anxiety affecting attendance — needs counselling input."
            value={form.reason}
            onChange={set("reason")}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Slot start" hint="Optional proposed time.">
            <input
              type="datetime-local"
              className="input"
              value={form.slot_start}
              onChange={set("slot_start")}
            />
          </Field>
          <Field label="Slot end" hint="Optional proposed time.">
            <input
              type="datetime-local"
              className="input"
              value={form.slot_end}
              onChange={set("slot_end")}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location or link">
            <input
              className="input"
              placeholder="Student Hub / Video Link"
              value={form.location_or_link}
              onChange={set("location_or_link")}
            />
          </Field>
          <Field label="Response deadline (hours)" hint="1–336. Default 48.">
            <input
              type="number"
              min={1}
              max={336}
              className="input"
              placeholder="48"
              value={form.deadline_hours}
              onChange={set("deadline_hours")}
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

function RejectModal({ open, onClose, onConfirm, busy }) {
  const [reason, setReason] = useState("");
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reject this handoff"
      subtitle="Tell the referring team why — it goes straight back to the timeline."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            disabled={busy || reason.trim().length < 3}
            onClick={() => onConfirm(reason.trim())}
          >
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Reject handoff
          </button>
        </>
      }
    >
      <textarea
        required
        minLength={3}
        rows={4}
        className="input resize-y"
        placeholder="e.g. Not our remit — refer to Financial Aid instead."
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
    </Modal>
  );
}

export default function HandoffTab({ caseData, refreshCase, isStudent, isCaseOwner, isSupport }) {
  const { push } = useToast();
  const [creating, setCreating] = useState(false);
  const [rejecting, setRejecting] = useState(null);
  const [busy, setBusy] = useState(false);

  const canPropose = isCaseOwner;
  const canRespondAsStaff = isSupport;

  const listQ = useAsync(() => handoffApi.list(caseData.id), [caseData.id]);
  const deptsQ = useAsync(() => workflows.departments(), []);

  const handoffs = listQ.data || [];
  const departments = deptsQ.data || [];

  async function act(fn, msg) {
    setBusy(true);
    try {
      await fn();
      push(msg, "success");
      listQ.reload();
      refreshCase();
    } catch (err) {
      push(err.message, "error");
    } finally {
      setBusy(false);
      setRejecting(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Warm handoffs</h2>
          <p className="text-sm text-slate-500">
            Every handoff has a 48-hour clock. Overdue ones escalate automatically.
          </p>
        </div>
        {canPropose ? (
          <button className="btn-primary" onClick={() => setCreating(true)}>
            + Propose handoff
          </button>
        ) : null}
      </div>
      {listQ.loading ? (
        <Loading label="Loading handoffs…" />
      ) : listQ.error ? (
        <ErrorBanner error={listQ.error} onRetry={listQ.reload} />
      ) : handoffs.length === 0 ? (
        <EmptyState
          icon=""
          title="No handoffs yet"
          description={
            isStudent
              ? "If your case needs another team, your case owner will propose a handoff here — you'll confirm the slot."
              : "Propose a handoff to bring another department into this case."
          }
          action={
            canPropose ? (
              <button className="btn-primary" onClick={() => setCreating(true)}>
                + Propose handoff
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-4">
          {handoffs.map((h) => {
            const dept = departments.find((d) => d.id === h.receiving_department_id);
            const clock = timeUntil(h.deadline_at);
            const canConfirm = isStudent && h.status === "pending_student_confirmation";
            const canRespond =
              canRespondAsStaff && h.status === "pending_acceptance";

            return (
              <Card key={h.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge value={h.status} />
                      <Badge tone="violet">{dept?.name || "Department"}</Badge>
                      {h.student_confirmed ? <Badge tone="success">Slot confirmed</Badge> : null}
                      {h.escalated_at ? <Badge tone="danger">Escalated</Badge> : null}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                      {h.reason}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-400">
                      <span>Proposed {formatDate(h.created_at)}</span>
                      <span>
                        Deadline{" "}
                        <strong
                          className={`font-semibold ${clock?.overdue ? "text-danger-600" : "text-slate-600"}`}
                        >
                          {formatDate(h.deadline_at)}
                        </strong>
                        {clock ? ` (${clock.label})` : ""}
                      </span>
                      {h.accepted_at ? <span>Accepted {formatDate(h.accepted_at)}</span> : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    {canConfirm ? (
                      <button
                        className="btn-primary py-2 text-xs"
                        disabled={busy}
                        onClick={() =>
                          act(() => handoffApi.confirmSlot(h.id, true), "Slot confirmed.")
                        }
                      >
                        Confirm slot
                      </button>
                    ) : null}
                    {canConfirm ? (
                      <button
                        className="btn-secondary py-2 text-xs"
                        disabled={busy}
                        onClick={() =>
                          act(() => handoffApi.confirmSlot(h.id, false), "Slot declined.")
                        }
                      >
                        Decline slot
                      </button>
                    ) : null}
                    {canRespond ? (
                      <>
                        <button
                          className="btn-primary py-2 text-xs"
                          disabled={busy}
                          onClick={() => act(() => handoffApi.accept(h.id), "Handoff accepted.")}
                        >
                          Accept
                        </button>
                        <button
                          className="btn-secondary py-2 text-xs"
                          disabled={busy}
                          onClick={() => setRejecting(h)}
                        >
                          Reject
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                {h.shared_summary_snapshot ? (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Shared summary snapshot
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                      {h.shared_summary_snapshot}
                    </p>
                  </div>
                ) : null}

                {h.status === "rejected" && h.rejected_reason ? (
                  <InfoBanner tone="danger">
                    <strong>Rejected:</strong> {h.rejected_reason}
                  </InfoBanner>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <SectionTitle title="How a warm handoff flows" />
      <Card className="p-5">
        <ol className="grid gap-4 sm:grid-cols-4">
          {[
            ["1", "Proposed", "Referrer or case owner picks a department and reason."],
            ["2", "Student confirms", "The student confirms the proposed slot."],
            ["3", "Team accepts", "The receiving department accepts or rejects."],
            ["4", "48h clock", "No response in 48 hours → automatic escalation."],
          ].map(([n, title, desc]) => (
            <li key={n} className="rounded-xl border border-slate-200 p-3.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                {n}
              </span>
              <p className="mt-2 text-sm font-semibold text-slate-800">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
            </li>
          ))}
        </ol>
      </Card>

      <CreateHandoffModal
        open={creating}
        onClose={() => setCreating(false)}
        caseId={caseData.id}
        departments={departments}
        onCreated={() => {
          setCreating(false);
          listQ.reload();
          refreshCase();
        }}
      />
      <RejectModal
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        busy={busy}
        onConfirm={(reason) => act(() => handoffApi.reject(rejecting.id, reason), "Handoff rejected.")}
      />
    </div>
  );
}
