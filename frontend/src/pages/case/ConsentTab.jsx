import { useMemo, useState } from "react";
import { consent as consentApi, workflows } from "../../api/endpoints";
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
import { formatDate, titleCase } from "../../lib/format";

const SCOPES = [
  ["case_overview", "Case overview", "Basic case details and status"],
  ["story_video", "Story video", "The original uploaded story media"],
  ["transcript", "Transcript", "The written-out version of the story"],
  ["summary", "Summary", "The approved shared summary"],
  ["timeline", "Timeline", "Notes and events on the case"],
  ["appointments", "Appointments", "Booked slots and confirmations"],
  ["swarm", "Swarm", "Multi-team tasks and activity"],
];

const ALL_SCOPES = SCOPES.map(([scope]) => scope);

function GrantConsentModal({ open, onClose, caseId, departments, onSaved }) {
  const { push } = useToast();
  const [selected, setSelected] = useState(() => departments.map((d) => d.id));
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const selectAll = () => setSelected(departments.map((d) => d.id));
  const clearAll = () => setSelected([]);
  const toggle = (deptId) =>
    setSelected((prev) =>
      prev.includes(deptId) ? prev.filter((x) => x !== deptId) : [...prev, deptId],
    );

  async function submit(e) {
    e.preventDefault();
    setError(null);
    const permissions = departments
      .filter((d) => selected.includes(d.id))
      .map((d) => ({ department_id: d.id, scopes: ALL_SCOPES }));
    if (permissions.length === 0) {
      setError("Select at least one department.");
      return;
    }
    setBusy(true);
    try {
      await consentApi.create(caseId, {
        notes: notes.trim() || null,
        permissions,
      });
      push("Consent granted.", "success");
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
      size="lg"
      title="Grant sharing consent"
      subtitle="Pick the departments you want to share with. Each one gets every section of this case, and you can change it at any time."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="grant-consent" disabled={busy} className="btn-primary">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Grant consent
          </button>
        </>
      }
    >
      <form id="grant-consent" onSubmit={submit} className="space-y-5">
        {error ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-500">
            All departments are selected by default. Grant in one click, or untick any you don't
            want to share with.
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost py-1.5 text-xs" onClick={selectAll}>
              Select all
            </button>
            <button type="button" className="btn-ghost py-1.5 text-xs" onClick={clearAll}>
              Clear all
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {departments.map((d) => {
            const on = selected.includes(d.id);
            return (
              <label
                key={d.id}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition ${
                  on
                    ? "border-brand-400 bg-brand-50/70"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(d.id)}
                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-xs font-bold text-brand-600">
                  {d.code}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-800">{d.name}</span>
                  <span className="block truncate text-xs text-slate-400">{d.contact_email}</span>
                </span>
                <span className="shrink-0 text-xs font-medium text-slate-400">
                  {on ? "All sections" : "Not shared"}
                </span>
              </label>
            );
          })}
        </div>

        <Field label="Notes" hint="Optional. Why you're sharing, and with whom.">
          <input
            className="input"
            placeholder="e.g. Sharing with counselling after my own request"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

function AccessLog({ caseId }) {
  const q = useAsync(() => consentApi.accessLog(caseId), [caseId]);
  const logs = q.data || [];

  return (
    <Card className="p-5">
      <SectionTitle
        title="Who viewed this case"
        subtitle="Every restricted read and write is recorded — including denials."
      />
      {q.loading ? (
        <Loading label="Loading access log…" />
      ) : q.notFound ? (
        <EmptyState icon="" title="No case" />
      ) : q.error ? (
        <ErrorBanner error={q.error} onRetry={q.reload} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon=""
          title="Nobody has opened this case yet"
          description="Once departments access your story, their name, role and what they looked at will appear here."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
                <th className="py-2.5 pr-4 font-semibold">Viewer</th>
                <th className="py-2.5 pr-4 font-semibold">Role</th>
                <th className="py-2.5 pr-4 font-semibold">Resource</th>
                <th className="py-2.5 pr-4 font-semibold">Action</th>
                <th className="py-2.5 pr-4 font-semibold">Result</th>
                <th className="py-2.5 font-semibold">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id} className="text-slate-600">
                  <td className="py-3 pr-4">
                    <p className="font-medium text-slate-800">{l.viewer_name || "Unknown user"}</p>
                    {l.department_name ? (
                      <p className="text-xs text-slate-400">{l.department_name}</p>
                    ) : null}
                  </td>
                  <td className="py-3 pr-4 capitalize">{titleCase(l.user_role)}</td>
                  <td className="py-3 pr-4">
                    <Badge tone="slate">{titleCase(l.resource_type)}</Badge>
                  </td>
                  <td className="py-3 pr-4">{titleCase(l.action)}</td>
                  <td className="py-3 pr-4">
                    <Badge tone={l.granted ? "success" : "danger"}>
                      {l.granted ? "Granted" : "Denied"}
                    </Badge>
                    {!l.granted && l.reason ? (
                      <p className="mt-1 max-w-[180px] truncate text-xs text-slate-400" title={l.reason}>
                        {l.reason}
                      </p>
                    ) : null}
                  </td>
                  <td className="py-3 text-xs text-slate-400">{formatDate(l.accessed_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default function ConsentTab({ caseData, user, isStudent }) {
  const { push } = useToast();
  const [granting, setGranting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(null);
  const [busy, setBusy] = useState(false);

  const consentsQ = useAsync(() => consentApi.list(caseData.id), [caseData.id]);
  const deptsQ = useAsync(() => workflows.departments(), []);

  const records = consentsQ.data || [];
  const departments = deptsQ.data || [];
  const active = records.find((r) => r.status === "active") || null;

  const deptName = useMemo(() => {
    const m = {};
    departments.forEach((d) => (m[d.id] = d.name));
    return m;
  }, [departments]);

  const editable = isStudent && active?.status === "active";

  async function withdraw() {
    setBusy(true);
    try {
      await consentApi.update(caseData.id, withdrawing.id, {
        status: "withdrawn",
        reason: "Withdrawn by student",
      });
      push("Consent withdrawn — department access revoked.", "success");
      setWithdrawing(null);
      consentsQ.reload();
    } catch (err) {
      push(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function toggleScope(record, departmentId, scope) {
    const byDept = {};
    for (const p of record.permissions) {
      if (!p.is_granted) continue;
      (byDept[p.department_id] = byDept[p.department_id] || []).push(p.scope);
    }
    const current = new Set(byDept[departmentId] || []);
    if (current.has(scope)) current.delete(scope);
    else current.add(scope);

    const permissions = Object.entries(byDept)
      .map(([dept, scopes]) => ({ department_id: dept, scopes }))
      .filter((p) => !(p.department_id === departmentId && current.size === 0));

    if (current.size > 0) {
      const idx = permissions.findIndex((p) => p.department_id === departmentId);
      const entry = { department_id: departmentId, scopes: Array.from(current) };
      if (idx >= 0) permissions[idx] = entry;
      else permissions.push(entry);
    }

    if (permissions.length === 0) {
      push("Grant at least one scope, or withdraw consent instead.", "error");
      return;
    }

    try {
      await consentApi.update(caseData.id, record.id, { permissions });
      push("Sharing permissions updated.", "success");
      consentsQ.reload();
    } catch (err) {
      push(err.message, "error");
    }
  }

  async function toggleDepartment(record, departmentId) {
    const byDept = {};
    for (const p of record.permissions) {
      if (!p.is_granted) continue;
      (byDept[p.department_id] = byDept[p.department_id] || []).push(p.scope);
    }
    if ((byDept[departmentId] || []).length > 0) delete byDept[departmentId];
    else byDept[departmentId] = [...ALL_SCOPES];

    const permissions = Object.entries(byDept).map(([dept, scopes]) => ({
      department_id: dept,
      scopes,
    }));
    if (permissions.length === 0) {
      push("Grant at least one department, or withdraw consent instead.", "error");
      return;
    }
    try {
      await consentApi.update(caseData.id, record.id, { permissions });
      push("Sharing permissions updated.", "success");
      consentsQ.reload();
    } catch (err) {
      push(err.message, "error");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Sharing consent</h2>
          <p className="text-sm text-slate-500">
            {active
              ? "One active consent record controls what departments can see."
              : "No active consent — departments currently see nothing beyond the case shell."}
          </p>
        </div>
        {isStudent ? (
          <button className="btn-primary" onClick={() => setGranting(true)}>
            {active ? "Replace consent" : "+ Grant consent"}
          </button>
        ) : null}
      </div>

      {!isStudent && !active ? (
        <InfoBanner tone="amber">
           The student hasn't granted sharing consent yet, so most of this case is locked.
        </InfoBanner>
      ) : null}

      {consentsQ.loading ? (
        <Loading label="Loading consent records…" />
      ) : consentsQ.error ? (
        <ErrorBanner error={consentsQ.error} onRetry={consentsQ.reload} />
      ) : records.length === 0 ? (
        <EmptyState
          icon=""
          title="No consent record yet"
          description={
            isStudent
              ? "Choose which departments can see which parts of your story."
              : "Waiting for the student to confirm sharing permissions."
          }
          action={
            isStudent ? (
              <button className="btn-primary" onClick={() => setGranting(true)}>
                + Grant consent
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-4">
          {records.map((r) => {
            const byDept = {};
            for (const p of r.permissions) {
              byDept[p.department_id] = byDept[p.department_id] || [];
              byDept[p.department_id].push(p);
            }
            const isActive = r.status === "active";

            return (
              <Card key={r.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge value={r.status} />
                      <span className="text-xs text-slate-400">
                        Granted {formatDate(r.granted_at)}
                      </span>
                      {r.withdrawn_at ? (
                        <span className="text-xs text-slate-400">
                          · Withdrawn {formatDate(r.withdrawn_at)}
                        </span>
                      ) : null}
                    </div>
                    {r.notes ? (
                      <p className="hang-quote mt-2 text-sm italic text-slate-500">{r.notes}</p>
                    ) : null}
                  </div>

                  {isStudent && isActive ? (
                    <button
                      className="btn-danger py-2 text-xs"
                      onClick={() => setWithdrawing(r)}
                      disabled={busy}
                    >
                      Withdraw consent
                    </button>
                  ) : null}
                </div>

                <div className="mt-4 space-y-3">
                  {Object.entries(byDept).map(([deptId, perms]) => {
                    const grantedCount = perms.filter((p) => p.is_granted).length;
                    const sharing = isActive && grantedCount > 0;
                    return (
                      <div key={deptId} className="rounded-xl border border-slate-200 p-3.5">
                        <label className={`flex items-center gap-3 ${editable ? "cursor-pointer" : ""}`}>
                          <input
                            type="checkbox"
                            checked={sharing}
                            disabled={!editable || busy}
                            onChange={() => toggleDepartment(r, deptId)}
                            className="h-4 w-4 shrink-0 rounded border-slate-300 text-success-600 focus:ring-success-500 disabled:opacity-50"
                          />
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500">
                            {deptId.slice(0, 4).toUpperCase()}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-800">
                              {deptName[deptId] || "Department"}
                            </span>
                            <span className="block text-xs text-slate-400">
                              {sharing
                                ? `${grantedCount} of ${SCOPES.length} sections shared`
                                : isActive
                                  ? "Nothing shared"
                                  : grantedCount > 0
                                    ? `${grantedCount} section${grantedCount === 1 ? "" : "s"} were shared`
                                    : "No access"}
                            </span>
                          </span>
                          <Badge tone={sharing ? "success" : "slate"}>
                            {sharing ? "Sharing" : isActive ? "Off" : "Revoked"}
                          </Badge>
                        </label>

                        {isActive ? (
                          <details className="mt-2.5">
                            <summary className="cursor-pointer text-xs font-medium text-slate-400 hover:text-slate-600">
                              Fine-tune sections
                            </summary>
                            <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                              {SCOPES.map(([scope, label]) => {
                                const perm = perms.find((p) => p.scope === scope);
                                const granted = !!perm?.is_granted;
                                return (
                                  <label
                                    key={scope}
                                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm ${
                                      granted
                                        ? "border-success-200 bg-success-50/60 text-success-800"
                                        : "border-slate-200 bg-slate-50 text-slate-400"
                                    } ${editable ? "cursor-pointer" : "cursor-default"}`}
                                    title={editable ? "Click to change" : undefined}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={granted}
                                      disabled={!editable}
                                      onChange={() => toggleScope(r, deptId, scope)}
                                      className="h-3.5 w-3.5 rounded border-slate-300 text-success-600 focus:ring-success-500 disabled:opacity-50"
                                    />
                                    <span className="truncate">{label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </details>
                        ) : null}
                      </div>
                    );
                  })}

                  {Object.keys(byDept).length === 0 ? (
                    <p className="text-sm text-slate-400">No department permissions on this record.</p>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AccessLog caseId={caseData.id} />

      <GrantConsentModal
        key={granting ? "open" : "closed"}
        open={granting}
        onClose={() => setGranting(false)}
        caseId={caseData.id}
        departments={departments}
        onSaved={() => {
          setGranting(false);
          consentsQ.reload();
        }}
      />

      <Modal
        open={!!withdrawing}
        onClose={() => setWithdrawing(null)}
        title="Withdraw consent?"
        subtitle="Every department loses access to your story immediately."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setWithdrawing(null)}>
              Keep sharing
            </button>
            <button type="button" className="btn-danger" onClick={withdraw} disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : null}
              Withdraw everything
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Withdrawing stops all department access to your case data — transcripts, summaries,
          timeline and appointments. You can grant consent again later, but the previous record
          will stay withdrawn in your history.
        </p>
      </Modal>
    </div>
  );
}
