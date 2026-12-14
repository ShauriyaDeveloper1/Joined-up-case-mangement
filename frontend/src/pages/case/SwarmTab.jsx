import { useState } from "react";
import { swarm as swarmApi, users as usersApi, workflows } from "../../api/endpoints";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../context/ToastContext";
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  InfoBanner,
  Loading,
  Modal,
  ProgressBar,
  SectionTitle,
  Spinner,
  StatusBadge,
} from "../../components/ui";
import { formatDate, timeUntil, titleCase } from "../../lib/format";

const TASK_STATUSES = ["pending", "in_progress", "completed", "blocked"];

function AddMemberModal({ open, onClose, swarmId, existingIds, departments, onSaved }) {
  const { push } = useToast();
  const [userId, setUserId] = useState("");
  const [deptId, setDeptId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const usersQ = useAsync(() => usersApi.list(), [open], { enabled: open });
  const candidates = (usersQ.data || []).filter(
    (u) => u.role !== "student" && !existingIds.includes(u.id),
  );

  async function submit(e) {
    e.preventDefault();
    setError(null);
    const chosen = candidates.find((u) => u.id === userId);
    const department = deptId || chosen?.department_id;
    if (!department) {
      setError("Pick a department for this member.");
      return;
    }
    setBusy(true);
    try {
      await swarmApi.addMember(swarmId, { user_id: userId, department_id: department });
      push("Member added to the swarm.", "success");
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
      title="Add a team member"
      subtitle="Choose a staff member from a department involved in the case."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="add-member" disabled={busy} className="btn-primary">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Add member
          </button>
        </>
      }
    >
      <form id="add-member" onSubmit={submit} className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {error}
          </div>
        ) : null}

        <Field label="Person">
          <select required className="input" value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">
              {usersQ.loading ? "Loading people…" : "Choose someone…"}
            </option>
            {candidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} ({titleCase(u.role)})
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Department"
          hint="Pre-filled from the person's own department when available."
        >
          <select className="input" value={deptId} onChange={(e) => setDeptId(e.target.value)}>
            <option value="">Auto (their department)</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
        </Field>
      </form>
    </Modal>
  );
}

function AddTaskModal({ open, onClose, swarmId, members, departments, onSaved }) {
  const { push } = useToast();
  const [form, setForm] = useState({
    title: "",
    description: "",
    assigned_to_id: "",
    department_id: "",
    deadline_at: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (!form.deadline_at) {
      setError("Set a deadline.");
      return;
    }
    setBusy(true);
    try {
      await swarmApi.createTask(swarmId, {
        title: form.title.trim(),
        description: form.description.trim() || null,
        assigned_to_id: form.assigned_to_id,
        deadline_at: new Date(form.deadline_at).toISOString(),
        ...(form.department_id ? { department_id: form.department_id } : {}),
      });
      push("Task created and assignee notified.", "success");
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
      title="New swarm task"
      subtitle="The assignee gets a notification and a 24-hour deadline reminder."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="add-task" disabled={busy} className="btn-primary">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            Create task
          </button>
        </>
      }
    >
      <form id="add-task" onSubmit={submit} className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {error}
          </div>
        ) : null}

        <Field label="Title">
          <input
            required
            minLength={2}
            maxLength={255}
            className="input"
            placeholder="e.g. Arrange initial counselling appointment"
            value={form.title}
            onChange={set("title")}
          />
        </Field>

        <Field label="Description">
          <textarea
            rows={3}
            className="input resize-y"
            placeholder="What exactly needs doing…"
            value={form.description}
            onChange={set("description")}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Assign to">
            <select
              required
              className="input"
              value={form.assigned_to_id}
              onChange={set("assigned_to_id")}
            >
              <option value="">Choose a member…</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.display_name || m.user_id.slice(0, 8) + "…"}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Deadline">
            <input
              type="datetime-local"
              required
              className="input"
              value={form.deadline_at}
              onChange={set("deadline_at")}
            />
          </Field>
        </div>

        <Field label="Department" hint="Defaults to the assignee's department.">
          <select className="input" value={form.department_id} onChange={set("department_id")}>
            <option value="">Auto</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
        </Field>
      </form>
    </Modal>
  );
}

export default function SwarmTab({ caseData, user, isStudent, isCaseOwner, isSupport }) {
  const { push } = useToast();
  const [addingMember, setAddingMember] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);

  const swarmQ = useAsync(() => swarmApi.get(caseData.id), [caseData.id]);
  const usersQ = useAsync(() => usersApi.list().catch(() => []), []);
  const deptsQ = useAsync(() => workflows.departments(), []);

  const swarm = swarmQ.notFound ? null : swarmQ.data;
  const departments = deptsQ.data || [];
  const nameMap = {};
  (usersQ.data || []).forEach((u) => (nameMap[u.id] = u.full_name));

  const members = (swarm?.members || []).map((m) => ({
    ...m,
    display_name: nameMap[m.user_id] || m.user_id.slice(0, 8) + "…",
  }));

  const tasks = swarm?.tasks || [];
  const doneCount = tasks.filter((t) => t.status === "completed").length;

  async function run(fn, msg) {
    setBusy(true);
    try {
      await fn();
      if (msg) push(msg, "success");
      swarmQ.reload();
    } catch (err) {
      push(err.message, "error");
    } finally {
      setBusy(false);
      setClosing(false);
    }
  }

  if (swarmQ.loading) return <Loading label="Loading swarm…" />;

  if (swarmQ.error && !swarmQ.notFound) {
    return <ErrorBanner error={swarmQ.error} onRetry={swarmQ.reload} />;
  }

  if (!swarm) {
    return (
      <div className="space-y-5">
        <EmptyState
          icon=""
          title="No swarm on this case yet"
          description={
            isStudent
              ? "When your case needs more than one team, a case owner will spin up a swarm and you'll see its progress here."
              : "A swarm wraps counsellors, advisors and admins around one student without creating duplicate cases. Three or more departments usually means it's time."
          }
          action={
            isCaseOwner ? (
              <button
                className="btn-primary"
                disabled={busy}
                onClick={() => run(() => swarmApi.create(caseData.id, {}), "Swarm created.")}
              >
                {busy ? <Spinner className="h-4 w-4" /> : null}
                Create swarm
              </button>
            ) : null
          }
        />
      </div>
    );
  }

  const isActiveSwarm = swarm.status === "active";
  const canManageSwarm = isCaseOwner && isActiveSwarm;
  const canManageTasks = (isCaseOwner || isSupport) && isActiveSwarm;

  return (
    <div className="space-y-5">
      {/* Header */}
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-sans text-base font-semibold text-ink">{swarm.title}</h2>
              <StatusBadge value={swarm.status} />
              <Badge tone="violet">{members.length} member{members.length === 1 ? "" : "s"}</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Created {formatDate(swarm.created_at)}
              {swarm.closed_at ? ` · Closed ${formatDate(swarm.closed_at)}` : ""}
            </p>
          </div>
          {canManageSwarm ? (
            <button className="btn-secondary py-2 text-xs" onClick={() => setClosing(true)}>
              Close swarm
            </button>
          ) : null}
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-500">
              {doneCount} of {tasks.length} tasks complete
            </span>
            <span className="font-bold text-slate-700">
              {swarm.completion_percentage}%
            </span>
          </div>
          <ProgressBar
            value={swarm.completion_percentage}
            tone={swarm.completion_percentage === 100 ? "success" : "brand"}
          />
        </div>

        {swarm.closure_notes ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Closure notes
            </p>
            <p className="mt-1 text-sm text-slate-600">{swarm.closure_notes}</p>
          </div>
        ) : null}
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        {/* Tasks */}
        <Card className="p-5">
          <SectionTitle
            title="Tasks"
            subtitle="Each task has an owner, a department and a deadline."
            action={
              canManageTasks ? (
                <button className="btn-primary py-2 text-xs" onClick={() => setAddingTask(true)}>
                  + Task
                </button>
              ) : null
            }
          />

          {tasks.length === 0 ? (
            <EmptyState icon="" title="No tasks yet" description="Break the support plan into owned, dated actions." />
          ) : (
            <ul className="space-y-2.5">
              {tasks.map((t) => {
                const clock = timeUntil(t.deadline_at);
                const overdue = clock?.overdue && t.status !== "completed";
                return (
                  <li
                    key={t.id}
                    className="rounded-xl border border-slate-200 p-3.5 transition hover:border-slate-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className={`text-sm font-semibold ${
                              t.status === "completed" ? "text-slate-400 line-through" : "text-slate-800"
                            }`}
                          >
                            {t.title}
                          </p>
                          <StatusBadge value={t.status} />
                        </div>
                        {t.description ? (
                          <p className="mt-1 text-xs text-slate-500">{t.description}</p>
                        ) : null}
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                          <span className="font-medium text-slate-500">
                            {nameMap[t.assigned_to_id] || "Unassigned"}
                          </span>
                          <span className={overdue ? "font-semibold text-danger-600" : ""}>
                            {formatDate(t.deadline_at)}
                            {clock ? ` · ${clock.label}` : ""}
                          </span>
                          {t.completed_at ? <span>✓ {formatDate(t.completed_at)}</span> : null}
                        </div>
                      </div>

                      {canManageTasks ? (
                        <select
                          className="input w-auto shrink-0 py-1.5 text-xs"
                          value={t.status}
                          disabled={busy}
                          onChange={(e) =>
                            run(
                              () => swarmApi.updateTask(swarm.id, t.id, { status: e.target.value }),
                              "Task updated.",
                            )
                          }
                        >
                          {TASK_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {titleCase(s)}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-5">
          {/* Members */}
          <Card className="p-5">
            <SectionTitle
              title="Team members"
              action={
                canManageSwarm ? (
                  <button className="btn-secondary py-2 text-xs" onClick={() => setAddingMember(true)}>
                    + Member
                  </button>
                ) : null
              }
            />
            {members.length === 0 ? (
              <p className="text-sm text-slate-400">No members yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {members.map((m) => (
                  <li key={m.id} className="flex items-center gap-3">
                    <Avatar name={m.display_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {m.display_name}
                        {m.user_id === user?.id ? (
                          <span className="ml-1.5 text-xs text-slate-400">(you)</span>
                        ) : null}
                      </p>
                      <p className="truncate text-xs capitalize text-slate-400">
                        {titleCase(m.role)} · joined {formatDate(m.joined_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Activity feed */}
          <Card className="p-5">
            <SectionTitle title="Activity" />
            {(swarm.activities || []).length === 0 ? (
              <p className="text-sm text-slate-400">Nothing has happened yet.</p>
            ) : (
              <ol className="space-y-3">
                {[...(swarm.activities || [])]
                  .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                  .map((a) => (
                    <li key={a.id} className="flex gap-3">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                      <div className="min-w-0">
                        <p className="text-sm text-slate-600">{a.details}</p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {titleCase(a.action)} · {formatDate(a.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      <AddMemberModal
        open={addingMember}
        onClose={() => setAddingMember(false)}
        swarmId={swarm.id}
        existingIds={(swarm.members || []).map((m) => m.user_id)}
        departments={departments}
        onSaved={() => {
          setAddingMember(false);
          swarmQ.reload();
        }}
      />
      <AddTaskModal
        open={addingTask}
        onClose={() => setAddingTask(false)}
        swarmId={swarm.id}
        members={members}
        departments={departments}
        onSaved={() => {
          setAddingTask(false);
          swarmQ.reload();
        }}
      />
      <Modal
        open={closing}
        onClose={() => setClosing(false)}
        title="Close this swarm"
        subtitle="Tasks stop being editable once the swarm is closed."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setClosing(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-danger"
              disabled={busy}
              onClick={() => run(() => swarmApi.close(swarm.id, {}), "Swarm closed.")}
            >
              {busy ? <Spinner className="h-4 w-4" /> : null}
              Close swarm
            </button>
          </>
        }
      >
        <InfoBanner tone="slate">
          Closing records the final state on the case timeline. You can still read everything
          afterwards, but no new tasks can be added.
        </InfoBanner>
      </Modal>
    </div>
  );
}
