import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { cases as casesApi, workflows } from "../api/endpoints";
import { useAsync } from "../hooks/useAsync";
import { useCaseExtras } from "../hooks/useCaseExtras";
import { Avatar, Badge } from "./ui";
import { titleCase } from "../lib/format";

const ICONS = {
  home: <path d="M3 12l9-9 9 9M5 10v10a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V10" />,
  story: <path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />,
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 118 0v3" />
    </>
  ),
  heart: <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />,
  help: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.1 9a3 3 0 015.8 1c0 2-3 2-3 4" />
      <path d="M12 17h.01" />
    </>
  ),
  cases: <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />,
  handoff: <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />,
  swarm: (
    <>
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
    </>
  ),
  flag: (
    <>
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <path d="M4 22v-7" />
    </>
  ),
  departments: (
    <path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M9 13h.01M9 17h.01M15 9h.01M15 13h.01M15 17h.01" />
  ),
  bell: (
    <path d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
  ),
};

function Glyph({ name, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {ICONS[name]}
    </svg>
  );
}

const DEMO_ROLES = [
  ["Student", "maya.student@onestory.edu"],
  ["Case owner", "olivia.owner@onestory.edu"],
  ["Referrer", "rita.referrer@onestory.edu"],
  ["Counselling", "coun.lead@onestory.edu"],
  ["Financial Aid", "finaid.lead@onestory.edu"],
  ["Housing", "housing.lead@onestory.edu"],
];
const DEMO_PASSWORD = "DemoPass123!";

const STUDENT_TITLES = [
  ["/cases/", "Case detail"],
  ["/cases", "My cases"],
  ["/my-story", "My story"],
  ["/privacy", "Privacy and consent"],
  ["/check-ins", "Check-ins"],
  ["/help", "Help"],
  ["/notifications", "Notifications"],
  ["/dashboard", "My progress"],
];

const ADMIN_TITLES = [
  ["/cases/", "Case detail"],
  ["/cases", "Case queue"],
  ["/handoffs", "Handoffs"],
  ["/swarms", "Swarm rooms"],
  ["/crisis", "Crisis flags"],
  ["/notifications", "Notifications"],
  ["/departments", "Departments"],
  ["/dashboard", "Dashboard"],
];

function usePageTitle(entries) {
  const { pathname } = useLocation();
  const title = useMemo(() => {
    for (const [prefix, t] of entries) {
      if (pathname.startsWith(prefix)) return t;
    }
    return null;
  }, [pathname, entries]);
  useEffect(() => {
    if (title) document.title = `${title} · OneStory`;
  }, [title]);
  return title;
}

function useUnread() {
  const { pathname } = useLocation();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    workflows
      .notifications()
      .then((list) => setUnread(list.filter((n) => !n.is_read).length))
      .catch(() => setUnread(0));
  }, [pathname]);
  return unread;
}

function Bell({ unread }) {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate("/notifications")}
      className="relative min-h-[44px] min-w-[44px] rounded-xl p-2.5 text-muted transition hover:bg-line/40 hover:text-ink"
      aria-label="Notifications"
    >
      <Glyph name="bell" size={19} />
      {unread > 0 ? (
        <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-urgent px-1 text-xs font-bold text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </button>
  );
}

function AccountMenu() {
  const { user, login, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function switchRole(email) {
    if (email === user?.email) {
      setOpen(false);
      return;
    }
    try {
      await login(email, DEMO_PASSWORD);
      setOpen(false);
      navigate("/dashboard");
    } catch {
      setOpen(false);
      navigate("/login");
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[44px] items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-3 transition hover:bg-line/40"
        aria-label="Account menu"
      >
        <Avatar name={user?.full_name} />
        <span className="hidden text-sm font-medium text-ink sm:block">
          {user?.full_name?.split(" ")[0]}
        </span>
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-2 w-64 rounded-[10px] border border-line bg-surface p-1.5">
            <div className="px-3 py-2.5">
              <p className="truncate text-sm font-semibold text-ink">{user?.full_name}</p>
              <p className="truncate text-xs text-muted">{user?.email}</p>
            </div>
            <div className="border-t border-line px-1 pb-1 pt-1.5">
              <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                Switch demo role
              </p>
              {DEMO_ROLES.map(([label, email]) => (
                <button
                  key={email}
                  onClick={() => switchRole(email)}
                  className={`w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium transition hover:bg-paper ${
                    user?.email === email ? "text-primary" : "text-muted"
                  }`}
                >
                  {label}
                  <span className="ml-1 text-muted/80">· {email.split("@")[0]}</span>
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                logout();
                navigate("/login");
              }}
              className="mt-1 w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-urgent transition hover:bg-urgent-50"
            >
              Sign out
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

const STUDENT_TABS = [
  ["/dashboard", "My progress", "home", "Progress"],
  ["/my-story", "My story", "story", "Story"],
  ["/privacy", "Privacy and consent", "lock", "Privacy"],
  ["/check-ins", "Check-ins", "heart", "Check-ins"],
  ["/help", "Help", "help", "Help"],
];

export function StudentShell() {
  usePageTitle(STUDENT_TITLES);
  const unread = useUnread();

  return (
    <div className="min-h-[100svh]">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-3 px-5 sm:px-8">
          <NavLink to="/dashboard" className="text-xl font-semibold tracking-tight text-ink">
            OneStory<span className="align-top text-sm text-primary" aria-hidden="true">°</span>
          </NavLink>
          <div className="flex items-center gap-2">
            <Bell unread={unread} />
            <AccountMenu />
          </div>
        </div>
        <nav aria-label="Student navigation" className="mx-auto hidden max-w-6xl flex-wrap gap-1.5 px-5 pb-3 sm:flex sm:px-8">
          {STUDENT_TABS.map(([to, label, icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/dashboard"}
              className={({ isActive }) =>
                `inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm transition ${
                  isActive
                    ? "bg-primary-50 font-semibold text-primary"
                    : "font-medium text-muted hover:bg-paper hover:text-ink"
                }`
              }
            >
              <Glyph name={icon} size={16} />{label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl px-5 pt-8 pb-24 sm:px-8 sm:pt-10 sm:pb-12">
        <Outlet />
      </main>

      <nav aria-label="Student navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface sm:hidden">
        {STUDENT_TABS.map(([to, , icon, short]) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/dashboard"}
            className={({ isActive }) =>
              `flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition ${
                isActive ? "text-primary" : "text-muted"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Glyph name={icon} size={18} />
                <span className={isActive ? "font-semibold" : ""}>{short}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function AdminShell() {
  const { user, isSupport } = useAuth();
  const unread = useUnread();
  const pageTitle = usePageTitle(ADMIN_TITLES);

  const casesQ = useAsync(() => casesApi.list(), []);
  const list = casesQ.data?.items || [];
  const extras = useCaseExtras(list);

  const pendingHandoffs = Object.values(extras.data?.map || {}).reduce(
    (n, entry) =>
      n +
      (entry.handoffs || []).filter((h) =>
        ["pending_student_confirmation", "pending_acceptance", "escalated"].includes(h.status),
      ).length,
    0,
  );
  const openCrisis = list.filter((c) => c.is_crisis_flagged).length;

  const items = [
    ["/dashboard", "Dashboard", "home", 0],
    ["/cases", "Case queue", "cases", 0],
    ["/handoffs", "Handoffs", "handoff", pendingHandoffs],
    ...(isSupport
      ? []
      : [
          ["/swarms", "Swarm rooms", "swarm", 0],
          ["/crisis", "Crisis flags", "flag", openCrisis],
          ["/departments", "Departments", "departments", 0],
        ]),
  ];

  return (
    <div className="flex min-h-[100svh]">
      <aside className="sticky top-0 hidden h-[100svh] w-64 shrink-0 flex-col border-r border-line bg-paper px-3 py-5 lg:flex">
        <div className="mb-7 px-2">
          <p className="text-xl font-semibold leading-none tracking-tight text-ink">OneStory<span className="align-top text-sm text-primary" aria-hidden="true">°</span></p>
          <p className="mt-1.5 text-xs leading-snug text-muted">
            Staff workspace
          </p>
        </div>

        <nav aria-label="Staff navigation" className="flex flex-1 flex-col gap-1">
          {items.map(([to, label, icon, count]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/dashboard"}
              className={({ isActive }) =>
                `group relative flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive ? "bg-done text-primary" : "text-muted hover:bg-line/40 hover:text-ink"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary" />
                  ) : null}
                  <span className={isActive ? "text-primary" : "text-muted group-hover:text-ink"}>
                    <Glyph name={icon} />
                  </span>
                  {label}
                  {count > 0 ? (
                    <span className="ml-auto rounded-full bg-urgent-50 px-2 py-0.5 text-xs font-semibold text-urgent">
                      {count}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-4 rounded-[10px] border border-line bg-surface p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Signed in as</p>
          <p className="mt-1.5 truncate text-sm font-semibold text-ink">{user?.full_name}</p>
          <p className="mt-0.5 truncate text-xs text-muted">{user?.email}</p>
          <div className="mt-2.5">
            <Badge tone="brand">{titleCase(user?.role)}</Badge>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{pageTitle || "OneStory"}</p>
            </div>
            <div className="flex items-center gap-2">
              <Bell unread={unread} />
              <AccountMenu />
            </div>
          </div>

          <nav aria-label="Staff navigation" className="flex gap-1 overflow-x-auto border-t border-line px-3 py-2 lg:hidden">
            {items.map(([to, label, , count]) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/dashboard"}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                    isActive ? "bg-done text-primary" : "text-muted hover:bg-line/40"
                  }`
                }
              >
                {label}
                {count > 0 ? (
                  <span className="rounded-full bg-urgent px-1.5 py-0.5 text-xs font-bold text-white">
                    {count}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-8 sm:px-8 lg:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
