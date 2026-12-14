import { Fragment } from "react";
import { Link } from "react-router-dom";
import { StatusBadge } from "./ui";

export const STEPS = [
  "Story shared",
  "Case opened",
  "Handoff accepted",
  "Support under way",
  "Closed",
];

/** 0-based index of the furthest step the case has reached. */
export function progressIndex(c) {
  const stage = c?.current_stage || "";
  if (stage === "Case Closed" || c?.status === "closed") return 4;
  if (["Support Underway", "Swarm Active"].includes(stage)) return 3;
  if (stage === "Handoff Accepted") return 2;
  if (["Handoff Initiated", "Summary Approved", "Consent Confirmed"].includes(stage)) return 1;
  return 1; // case exists => opened
}

export function DotPath({ index }) {
  return (
    <span
      className="flex items-center"
      role="img"
      aria-label={`Progress: ${STEPS[index] || STEPS[0]}`}
    >
      {STEPS.map((step, i) => (
        <Fragment key={step}>
          {i > 0 ? (
            <span
              className={`h-px w-3 transition-colors duration-500 ${
                i <= index ? "bg-primary" : "bg-line"
              }`}
            />
          ) : null}
          <span
            tabIndex={0}
            title={step}
            aria-label={step}
            className={`h-2 w-2 shrink-0 rounded-full outline-offset-4 transition-colors duration-500 ${
              i <= index ? "bg-primary" : "border border-line bg-surface"
            }`}
          />
        </Fragment>
      ))}
    </span>
  );
}

function hoursUntil(value) {
  if (!value) return null;
  const ms = new Date(value).getTime() - Date.now();
  return Math.max(0, Math.round(ms / 3600000));
}

/** Human clock for the latest handoff on a case. */
export function handoffClock(h) {
  if (!h) return null;
  if (h.status === "accepted") return "Accepted";
  if (h.status === "escalated") return "Escalated to owner";
  if (h.status === "pending_student_confirmation") {
    const hrs = hoursUntil(h.deadline_at);
    return hrs === null ? "Waiting on student" : `Student confirms in ${hrs}h`;
  }
  if (h.status === "pending_acceptance") {
    const hrs = hoursUntil(h.deadline_at);
    if (hrs === null) return "Waiting on team";
    return hrs > 0 ? `Accepts within ${hrs}h` : "Escalates now";
  }
  return h.status.replace(/_/g, " ");
}

export default function CaseRow({ c, studentName, teamNames = [], handoff }) {
  const crisis = !!c.is_crisis_flagged;
  const clock = handoffClock(handoff);
  const index = progressIndex(c);

  return (
    <Link
      to={`/cases/${c.id}`}
      className={`block rounded-[8px] border-l-[3px] transition hover:bg-paper/70 ${
        crisis ? "border-l-urgent" : "border-l-transparent"
      }`}
    >
      <div className="px-4 py-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="font-mono text-xs text-muted">{c.case_number}</span>
          <span className="text-sm font-semibold text-ink">{studentName || "Student"}</span>
          <StatusBadge value={c.status} />
          <StatusBadge value={c.priority} />
          {crisis ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-urgent">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                <path d="M4 22v-7" />
              </svg>
              Crisis flag
            </span>
          ) : null}
          {clock ? (
            <span
              className={`ml-auto inline-flex items-center gap-1 font-mono text-xs ${
                clock.startsWith("Escalat") ? "text-urgent" : "text-muted"
              }`}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              {clock}
            </span>
          ) : null}
        </div>

        <p className="mt-1.5 text-[15px] font-medium text-ink">{c.title}</p>
        {c.description ? (
          <p className="mt-0.5 line-clamp-1 text-[13px] text-muted">{c.description}</p>
        ) : null}

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {teamNames.map((t) => (
            <span
              key={t}
              className="rounded-full border border-line bg-paper px-2 py-0.5 text-xs text-muted"
            >
              {t}
            </span>
          ))}
          {teamNames.length === 0 ? (
            <span className="text-xs text-muted/70">We're finding the right people for you</span>
          ) : null}
          <span className="ml-auto">
            <DotPath index={index} />
          </span>
        </div>
      </div>
    </Link>
  );
}
