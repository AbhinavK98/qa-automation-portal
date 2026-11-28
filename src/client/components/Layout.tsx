import {
  Activity,
  CalendarClock,
  FileBarChart,
  FolderTree,
  Gauge,
  LogOut,
  Map,
  MessageSquare,
  PlayCircle,
  Settings,
  TableProperties,
  UserRound,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { cn } from "../lib/cn";
import { ErrorBar } from "../lib/notify";
import { useSession } from "../lib/session";
import { useReducedMotion } from "../lib/settings";
import { clearBooted } from "./WelcomeSplash";
import { FeedbackWidget } from "./FeedbackWidget";

const links = [
  { to: "/summary", label: "Summary", icon: Gauge },
  { to: "/run-config", label: "Run Config", icon: PlayCircle },
  { to: "/runs", label: "Runs", icon: TableProperties },
  { to: "/schedules", label: "Schedules", icon: CalendarClock },
  { to: "/scenarios", label: "Scenarios", icon: FolderTree },
  { to: "/reports", label: "Reports", icon: FileBarChart },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/profile", label: "Profile", icon: UserRound },
];

const adminLinks = [
  { to: "/admin/feedback", label: "Feedback", icon: MessageSquare },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/test-map", label: "Test Map", icon: Map },
];

export function Layout() {
  const { user, logout, loading } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const [routeLoading, setRouteLoading] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (reducedMotion) return;
    setRouteLoading(true);
    const t = window.setTimeout(() => setRouteLoading(false), 360);
    return () => window.clearTimeout(t);
  }, [location.pathname, reducedMotion]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-slate-500">
        Loading session…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="app-shell flex min-h-screen" style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}>
      <ErrorBar />
      <aside
        className="dashboard-sidebar sticky top-0 flex h-screen w-[240px] shrink-0 flex-col bg-white"
        style={{ borderRight: "1px solid var(--border-subtle)" }}
      >
        {/* Brand Header */}
        <div className="dashboard-brand flex items-center gap-2.5 border-b border-slate-200 px-4 py-4">
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
            style={{ backgroundColor: "var(--primary-blue)" }}
          >
            QA
          </span>
          <div data-sidebar-logo className="truncate text-sm font-semibold text-slate-900">
            QA Automation Portal
          </div>
        </div>

        {/* Navigation */}
        <nav className="dashboard-navigation flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-3">
          {links.map((l) => (
            <NavItem key={l.to} {...l} />
          ))}

          {(user.role === "admin" || user.role === "superadmin") && (
            <>
              <div
                className="mt-6 mb-2 px-3 font-bold uppercase"
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.05em",
                  color: "var(--text-muted)",
                }}
              >
                {user.role === "superadmin" ? "SUPER ADMIN" : "ADMIN"}
              </div>
              {adminLinks.map((l) => (
                <NavItem key={l.to} {...l} />
              ))}
            </>
          )}
          {user.role === "superadmin" && (
            <NavItem to="/admin/activity" label="Activity" icon={Activity} />
          )}
        </nav>

        {/* Bottom User + Floating Feedback Pill */}
        <div className="dashboard-sidebar-footer border-t border-slate-200 p-3">
          <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-slate-800">{user.name}</div>
              <div className="truncate text-[11px] text-slate-400">{user.email}</div>
            </div>
            <button
              type="button"
              title="Sign out"
              onClick={() => {
                clearBooted();
                logout();
                navigate("/login");
              }}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackOpen(true)}
            className="rounded-full bg-[#475569] px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-white hover:bg-[#2563eb]"
          >
            FEEDBACK
          </button>
        </div>
      </aside>

      {/* Right-edge floating vertical feedback trigger */}
      <button
        type="button"
        onClick={() => setFeedbackOpen(true)}
        style={{ transform: "translateY(-50%) rotate(-90deg)" }}
        className="feedback-trigger-pill fixed top-1/2 -right-7 z-30 rounded-t-lg bg-[#475569] px-4 py-1.5 text-[11px] font-semibold tracking-widest text-white shadow-md"
      >
        FEEDBACK
      </button>

      <FeedbackWidget open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      <main className="app-main min-w-0 flex-1 p-7">
        {routeLoading && <div key={`bar-${location.pathname}`} className="motion-route-bar" />}
        <div key={location.pathname} className="motion-route-enter">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function NavItem({ to, label, icon: Icon }: { to: string; label: string; icon: typeof Gauge }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "sidebar-nav-item flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px]",
          isActive
            ? "sidebar-nav-active"
            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </NavLink>
  );
}
