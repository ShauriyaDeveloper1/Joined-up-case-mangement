import { useMemo } from "react";
import { Link } from "react-router-dom";
import { cases as casesApi, users as usersApi, workflows } from "../api/endpoints";
import { useAsync } from "../hooks/useAsync";
import { useAuth } from "../context/AuthContext";
import { useCaseExtras, latestHandoffFor, teamNamesFor, swarmFor } from "../hooks/useCaseExtras";
import { Card, EmptyState, ErrorBanner, Loading, SectionTitle } from "../components/ui";
import CaseRow from "../components/CaseRow";
import { relativeTime } from "../lib/format";
import { StudentProgress } from "./student/StudentPages";

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function FlagIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <path d="M4 22v-7" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
    </svg>
  );
}

const ICON_BY_KIND = { crisis: FlagIcon, handoff: ClockIcon, swarm: UsersIcon };

export default function Dashboard() {
  const { isStudent } = useAuth();
  return isStudent ? <StudentProgress /> : <StaffDashboard />;
}

function StaffDashboard() {
  const { user, isStudent, isStaff } = useAuth();
  const casesQ = useAsync(() => casesApi.list(), []);
  const notifQ = useAsync(() => workflows.notifications(), []);
  const usersQ = useAsync(() => usersApi.list().catch(() => []), []);

  const list = casesQ.data?.items || [];
  const notifications = notifQ.data || [];
  const unread = notifications.filter((n) => !n.is_read);
  const extras = useCaseExtras(list);
  const extrasData = extras.data;

  const names = useMemo(() => {
    const map = {};
    for (const u of usersQ.data || []) map[u.id] = u.full_name;
    if (user?.id) map[user.id] = user.full_name;
    return map;
  }, [usersQ.data, user]);
  const nameOf = (id) => names[id] || "Student";

  const deptName = (id) =>
    (extrasData?.departments || []).find((d) => d.id === id)?.name || "A support team";

  const needs = useMemo(() => {
    const items = [];
    for (const c of list) {
      const name = nameOf(c.student_id);
      const entry = extrasData?.map?.[c.id];
      const teams = teamNamesFor(extrasData, c.id);
      const swarm = swarmFor(extrasData, c.id);

      if (c.is_crisis_flagged && isStaff) {
        items.push({
          key: `crisis-${c.id}`,
          kind: "crisis",
          text: `Crisis flag on ${c.case_number}: review now`,
          action: "Review",
          to: `/cases/${c.id}`,
          urgent: true,
          order: 0,
        });
      }

      for (const h of (entry?.handoffs || []).filter((x) =>
        ["pending_student_confirmation", "pending_acceptance", "escalated"].includes(x.status),
      )) {
        const dept = deptName(h.receiving_department_id);
        const hrs = h.deadline_at
          ? Math.max(0, Math.round((new Date(h.deadline_at) - Date.now()) / 3600000))
          : null;
        if (h.status === "escalated") {
          items.push({
            key: `esc-${h.id}`,
            kind: "handoff",
            text: `${dept} still hasn't accepted ${name}'s handoff: escalated to the case owner`,
            action: "Open case",
            to: `/cases/${c.id}`,
            urgent: true,
            order: 1,
          });
        } else if (h.status === "pending_student_confirmation") {
          items.push({
            key: `stu-${h.id}`,
            kind: "handoff",
            text: isStudent
              ? `Confirm your ${dept} appointment slot${hrs !== null ? `: ${hrs}h until it escalates` : ""}`
              : `${name} hasn't confirmed the ${dept} slot${hrs !== null ? `: ${hrs}h until it escalates` : ""}`,
            action: isStudent ? "Review" : "Open case",
            to: `/cases/${c.id}`,
            order: 20 + (hrs ?? 99),
          });
        } else {
          items.push({
            key: `acc-${h.id}`,
            kind: "handoff",
            text: isStudent
              ? `${dept} is reviewing your referral${hrs !== null ? `: ${hrs}h left to accept` : ""}`
              : `${dept} hasn't accepted ${name}'s handoff${hrs !== null ? `: ${hrs}h until it escalates to you` : ""}`,
            action: "Open case",
            to: `/cases/${c.id}`,
            order: 10 + (hrs ?? 99),
          });
        }
      }

      if (isStaff && !swarm && teams.length >= 3) {
        items.push({
          key: `swarm-${c.id}`,
          kind: "swarm",
          text: `${name}'s case now involves ${teams.length} teams: open a swarm room`,
          action: "Open case",
          to: `/cases/${c.id}`,
          order: 15,
        });
      }
      if (isStaff && swarm) {
        const openTasks = (swarm.tasks || []).filter((t) => t.status !== "completed").length;
        if (openTasks > 0) {
          items.push({
            key: `swarmt-${c.id}`,
            kind: "swarm",
            text: `Swarm room for ${name}: ${openTasks} task${openTasks === 1 ? "" : "s"} still open`,
            action: "Open case",
            to: `/cases/${c.id}`,
            order: 30,
          });
        }
      }
    }
    const linkFor = { crisis: "/crisis", handoff: "/handoffs", swarm: "/swarms" };
    for (const item of items) {
      item.to = linkFor[item.kind] || item.to;
      item.action =
        item.kind === "crisis" ? "Review" : item.kind === "swarm" ? "Open swarm" : "Open handoffs";
    }
    return items.sort((a, b) => a.order - b.order).slice(0, 4);
  }, [list, extrasData, isStaff, isStudent, names]);

  if (casesQ.loading) return <Loading label="Loading your dashboard…" />;

  const first = user?.full_name?.split(" ")[0] || "there";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const active = list.filter((c) => c.status !== "closed").length;

  return (
    <div className="space-y-7">
      <ErrorBanner error={casesQ.error} onRetry={casesQ.reload} />

      <div>
        <h2 className="text-3xl tracking-tight text-ink">
          {greeting}, {first}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {isStudent
            ? "Your story stays yours. Here is what needs you today."
            : "Here is what needs you today across your cases."}
        </p>
      </div>

      {/* What needs you today */}
      <section>
        <SectionTitle title="What needs you today" />
        <Card>
          {extras.loading && list.length > 0 ? (
            <div className="px-5 py-6">
              <Loading label="Checking handoffs and flags…" />
            </div>
          ) : needs.length === 0 ? (
            <div className="px-5 py-8 text-sm text-muted">
              Nothing urgent right now. Your open cases are moving along.
            </div>
          ) : (
            <ul>
              {needs.map((n) => {
                const Icon = ICON_BY_KIND[n.kind] || ClockIcon;
                return (
                  <li
                    key={n.key}
                    className="flex flex-wrap items-center gap-3 px-5 py-3.5 last:border-0 [&:not(:last-child)]:border-b [&:not(:last-child)]:border-line/70"
                  >
                    <span className={n.urgent ? "text-urgent" : "text-muted"}>
                      <Icon />
                    </span>
                    <span
                      className={`min-w-0 flex-1 text-sm ${n.urgent ? "font-medium text-ink" : "text-ink"}`}
                    >
                      {n.text}
                    </span>
                    <Link to={n.to} className="btn-secondary px-3 py-1.5 text-xs">
                      {n.action}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </section>

      {/* Thin counts row */}
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
        <span><strong className="font-semibold text-ink">{list.length}</strong> total</span>
        <span><strong className="font-semibold text-ink">{active}</strong> active</span>
        <span><strong className="font-semibold text-ink">{needs.length}</strong> needs attention</span>
        <span><strong className="font-semibold text-ink">{unread.length}</strong> unread</span>
      </div>

      <div className="grid gap-7 xl:grid-cols-[1.6fr_1fr]">
        {/* Recent cases */}
        <div>
          <SectionTitle
            title={isStudent ? "Your recent cases" : "Recent cases"}
            action={
              <div className="flex items-center gap-3">
                <Link to="/cases?new=1" className="text-sm font-semibold text-primary hover:underline">
                  + New case
                </Link>
                <Link to="/cases" className="text-sm font-semibold text-primary hover:underline">
                  View all
                </Link>
              </div>
            }
          />
          {list.length === 0 ? (
            <EmptyState
              title="No cases yet"
              description={
                isStudent
                  ? "Open a case and tell your story in your own words."
                  : "Create a case to get started with joined-up support."
              }
              action={
                <Link to={isStudent ? "/cases?new=1" : "/cases"} className="btn-primary">
                  {isStudent ? "Open your first case" : "Create a case"}
                </Link>
              }
            />
          ) : (
            <Card className="p-1">
              {list.slice(0, 4).map((c) => (
                <CaseRow
                  key={c.id}
                  c={c}
                  studentName={nameOf(c.student_id)}
                  teamNames={teamNamesFor(extrasData, c.id)}
                  handoff={latestHandoffFor(extrasData, c.id)}
                />
              ))}
            </Card>
          )}
        </div>

        {/* Notifications + privacy */}
        <div className="space-y-7">
          <div>
            <SectionTitle
              title="Notifications"
              action={
                <Link to="/notifications" className="text-sm font-semibold text-primary hover:underline">
                  View all
                </Link>
              }
            />
            <Card className="p-1.5">
              {notifQ.loading ? (
                <div className="px-4 py-6">
                  <Loading label="Loading notifications…" />
                </div>
              ) : notifications.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted">You're all caught up.</p>
              ) : (
                notifications.slice(0, 5).map((n) => (
                  <Link
                    key={n.id}
                    to="/notifications"
                    className="block rounded-lg px-3.5 py-3 transition hover:bg-paper"
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                          n.is_read ? "bg-line" : "bg-primary"
                        }`}
                      />
                      <div className="min-w-0">
                        <p
                          className={`truncate text-sm ${n.is_read ? "text-muted" : "font-medium text-ink"}`}
                        >
                          {n.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted">{n.message}</p>
                        <p className="mt-1 font-mono text-xs text-muted/80">
                          {relativeTime(n.created_at)}
                        </p>
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </Card>
          </div>

          {isStudent ? (
            <div>
              <SectionTitle title="Your privacy controls" />
              <Card className="space-y-3 p-4 text-sm text-muted">
                {[
                  "You grant consent per department and per data scope.",
                  "See exactly who viewed your case in the access log.",
                  "Approve or reject every AI-generated summary before sharing.",
                  "Withdraw consent at any time - access stops immediately.",
                ].map((text) => (
                  <p key={text} className="flex gap-2.5">
                    <span className="text-primary">-</span>
                    <span>{text}</span>
                  </p>
                ))}
              </Card>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
