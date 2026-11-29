import {
  Activity,
  CalendarClock,
  FileBarChart,
  FolderTree,
  Gauge,
  LogOut,
  Map,
  Menu,
  MessageSquare,
  PlayCircle,
  Settings,
  TableProperties,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { cn } from "../lib/cn";
import { ErrorBar } from "../lib/notify";
import { useSession } from "../lib/session";
import { useReducedMotion } from "../lib/settings";
import { clearBooted } from "./WelcomeSplash";
import { FeedbackWidget } from "./FeedbackWidget";
import { QaLoader3d } from "./QaLoader3d";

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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const firstRender = useRef(true);

  useEffect(() => {
    setMobileNavOpen(false);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (reducedMotion) return;
    setRouteLoading(true);
    const t = window.setTimeout(() => setRouteLoading(false), 460);
    return () => window.clearTimeout(t);
  }, [location.pathname, reducedMotion]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileNavOpen]);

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
    <div className="app-shell flex min-h-screen flex-col lg:flex-row" style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}>
      <ErrorBar />

      {/* Mobile / Tablet Top Chrome */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-sm lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Open navigation"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(true)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
            style={{ backgroundColor: "var(--primary-blue)" }}
          >
            QA
          </span>
          <span className="truncate text-sm font-semibold text-slate-900">QA Automation Portal</span>
        </div>
        <button
          type="button"
          onClick={() => setFeedbackOpen(true)}
          className="min-h-[36px] rounded-full bg-[#475569] px-3 py-1 text-[11px] font-semibold tracking-wide text-white hover:bg-[#2563eb]"
        >
          FEEDBACK
        </button>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileNavOpen && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "dashboard-sidebar fixed inset-y-0 left-0 z-50 flex h-screen w-[240px] shrink-0 flex-col bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:translate-x-0",
          mobileNavOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full",
        )}
        style={{ borderRight: "1px solid var(--border-subtle)" }}
      >
        {/* Brand Header */}
        <div className="dashboard-brand flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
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
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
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

      {/* Right-edge floating vertical feedback trigger (desktop/tablet) */}
      <button
        type="button"
        onClick={() => setFeedbackOpen(true)}
        style={{ transform: "translateY(-50%) rotate(-90deg)" }}
        className="feedback-trigger-pill fixed top-1/2 -right-7 z-30 hidden rounded-t-lg bg-[#475569] px-4 py-1.5 text-[11px] font-semibold tracking-widest text-white shadow-md md:block"
      >
        FEEDBACK
      </button>

      <FeedbackWidget open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      <main className="app-main relative min-w-0 flex-1 p-4 sm:p-6 lg:p-7">
        {routeLoading && <div key={`bar-${location.pathname}`} className="motion-route-bar" />}
        {routeLoading && (
          <div
            aria-hidden="true"
            className="modal-backdrop-enter pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-[#f8fafc]/70 backdrop-blur-[2px] lg:left-[240px]"
          >
            <div className="enterprise-card-elevated specular-card px-8 py-6">
              <QaLoader3d compact label="Loading QA Module…" sublabel="Syncing workspace state" />
            </div>
          </div>
        )}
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
          "sidebar-nav-item flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] lg:min-h-0 lg:py-2",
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
