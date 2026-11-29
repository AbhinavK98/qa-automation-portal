import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { CheckCircle2, Eye, EyeOff, Lock, Mail, Play, ShieldCheck, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { authConfigSchema, sessionSchema } from "../../shared/schemas";
import { triggerWelcomeSplash } from "../components/WelcomeSplash";
import { api } from "../lib/api";
import { createPkce, setToken } from "../lib/auth";
import { useMagnetic, useTilt3d } from "../lib/motion3d";
import { ErrorBar, useNotify } from "../lib/notify";
import { useSession } from "../lib/session";

export function LoginPage() {
  const { push } = useNotify();
  const { refresh, user } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@local.dev");
  const [password, setPassword] = useState("admin");
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<"local" | "firebase" | "oidc">("local");
  const [fbAction, setFbAction] = useState<"signin" | "signup">("signin");
  const [fbApiKey, setFbApiKey] = useState<string | undefined>();
  const [fbAuthDomain, setFbAuthDomain] = useState<string | undefined>();
  const [googleBusy, setGoogleBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authUrl, setAuthUrl] = useState<string | undefined>();
  const [clientId, setClientId] = useState<string | undefined>();
  const [redirectUri, setRedirectUri] = useState<string | undefined>();

  const stageTilt = useTilt3d<HTMLDivElement>(5);
  const ctaMag = useMagnetic<HTMLButtonElement>(4);

  useEffect(() => {
    void api("/api/auth/config", authConfigSchema, { onInvalid: push }).then((cfg) => {
      setMode(cfg.mode);
      setAuthUrl(cfg.authorizationUrl);
      setClientId(cfg.clientId);
      setRedirectUri(cfg.redirectUri);
      setFbApiKey(cfg.firebaseApiKey);
      setFbAuthDomain(cfg.firebaseAuthDomain);
    });
  }, [push]);

  useEffect(() => {
    if (user) navigate("/summary");
  }, [user, navigate]);

  async function onLocal(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api("/api/auth/login", sessionSchema, {
        method: "POST",
        body: JSON.stringify({ email, password }),
        onInvalid: push,
      });
      setToken(res.token);
      await refresh();
      triggerWelcomeSplash();
      navigate("/summary");
    } catch (err) {
      push(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function onOidc() {
    if (!authUrl || !clientId || !redirectUri) {
      push("OIDC is not configured");
      return;
    }
    const { challenge } = await createPkce();
    const url = new URL(authUrl);
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    window.location.href = url.toString();
  }

  async function onGoogleSignIn() {
    if (!fbApiKey || !fbAuthDomain) {
      push("Firebase Google Sign-In is not configured");
      return;
    }
    setGoogleBusy(true);
    try {
      const appUrl = "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
      const authUrlCdn = "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
      const appMod = (await import(/* @vite-ignore */ appUrl)) as {
        getApps: () => unknown[];
        initializeApp: (cfg: { apiKey: string; authDomain: string }) => unknown;
      };
      const authMod = (await import(/* @vite-ignore */ authUrlCdn)) as {
        getAuth: (app: unknown) => unknown;
        GoogleAuthProvider: new () => unknown;
        signInWithPopup: (
          auth: unknown,
          provider: unknown,
        ) => Promise<{ user: { getIdToken: () => Promise<string> } }>;
      };
      const app =
        appMod.getApps()[0] ??
        appMod.initializeApp({ apiKey: fbApiKey, authDomain: fbAuthDomain });
      const auth = authMod.getAuth(app);
      const provider = new authMod.GoogleAuthProvider();
      const cred = await authMod.signInWithPopup(auth, provider);
      const idToken = await cred.user.getIdToken();
      const res = await api("/api/auth/firebase", sessionSchema, {
        method: "POST",
        body: JSON.stringify({ idToken }),
        onInvalid: push,
      });
      setToken(res.token);
      await refresh();
      triggerWelcomeSplash();
      navigate("/summary");
    } catch (err) {
      push(err instanceof Error ? err.message : "Google sign-in failed");
    } finally {
      setGoogleBusy(false);
    }
  }

  return (
    <div
      className="hero-ambient-stage stage-3d-wrap flex min-h-screen items-center justify-center p-4 sm:p-6 lg:p-10"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <ErrorBar />

      <div
        style={{ "--card-index": 0 } as CSSProperties}
        className="enterprise-card-elevated specular-card motion-card-enter relative z-10 grid w-full max-w-[980px] overflow-hidden rounded-[18px] lg:grid-cols-12"
      >
        {/* Left Interactive 3D Animated Showcase (Desktop) */}
        <div
          ref={stageTilt.ref}
          onPointerMove={stageTilt.onPointerMove}
          onPointerLeave={stageTilt.onPointerLeave}
          className="tilt-3d-card relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0f172a] via-[#1e3a8a] to-[#2563eb] p-9 text-white lg:col-span-6 lg:flex"
        >
          {/* Floating Mesh Orbs & Slow Orbital Ring */}
          <div className="login-orb-1 motion-loop pointer-events-none absolute -top-16 -left-16 h-64 w-64 rounded-full bg-blue-400/25 blur-3xl" />
          <div className="login-orb-2 motion-loop pointer-events-none absolute -right-14 bottom-10 h-72 w-72 rounded-full bg-cyan-300/20 blur-3xl" />
          <div className="orbit-ring-slow motion-loop pointer-events-none absolute top-1/2 left-1/2 -mt-48 -ml-48 h-96 w-96 rounded-full border border-dashed border-white/15" />

          {/* Top Brand Pill */}
          <div className="hero-reveal-1 relative z-10 flex items-center justify-between">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-blue-200" />
              <span>Playwright Orchestrator</span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-blue-200">
              <span className="motion-badge-live motion-loop h-2 w-2 rounded-full bg-emerald-400" />
              Live Runner Ready
            </span>
          </div>

          {/* Floating Layered 3D Cards */}
          <div className="relative z-10 my-8 space-y-4">
            <div className="login-float-card motion-loop rounded-2xl border border-white/15 bg-white/10 p-4 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <Play className="h-3.5 w-3.5 fill-emerald-400 text-emerald-400" />
                  Commerce Smoke Suite
                </span>
                <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                  PASSED · 42s
                </span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div className="motion-skeleton motion-loop h-full w-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300" />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-blue-100/80">
                <span>Chromium · Staging</span>
                <span className="tabular-nums font-mono">12 / 12 specs</span>
              </div>
            </div>

            <div className="login-float-card-slow motion-loop ml-8 flex items-center justify-between rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-xs backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                <div>
                  <div className="font-semibold text-white">Allure Range Streaming</div>
                  <div className="text-[11px] text-blue-100/75">Zero-extraction instant reports</div>
                </div>
              </div>
              <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-[10px] text-blue-100">
                206 OK
              </span>
            </div>
          </div>

          {/* Bottom Tagline */}
          <div className="relative z-10">
            <h2 className="hero-reveal-2 text-xl font-semibold leading-snug text-white">
              Zero-gravity test execution for modern QA teams.
            </h2>
            <p className="hero-reveal-3 mt-1.5 text-xs text-blue-100/80">
              Trigger Playwright suites, stream live GitHub Actions logs, and inspect sandboxed Allure reports.
            </p>
          </div>
        </div>

        {/* Right Animated Form Panel */}
        <div className="flex flex-col justify-center bg-white p-6 sm:p-10 lg:col-span-6 lg:p-12">
          <div className="hero-reveal-1 mb-6 flex items-center gap-2.5">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold text-white shadow-sm"
              style={{ backgroundColor: "var(--primary-blue)" }}
            >
              QA
            </span>
            <div>
              <div className="text-sm font-semibold text-slate-900">QA Automation Portal</div>
              <div className="text-[11px] text-slate-400">Self-Hosted Enterprise</div>
            </div>
          </div>

          <h1
            className="hero-reveal-2 font-bold tracking-tight"
            style={{ fontSize: "1.65rem", color: "var(--text-primary)" }}
          >
            {mode === "firebase" && fbAction === "signup" ? "Create account" : "Welcome back"}
          </h1>
          <p className="hero-reveal-3 mt-1.5 mb-7 text-sm" style={{ color: "var(--text-secondary)" }}>
            Sign in to manage and run test automation workflows.
          </p>

          {mode === "local" || mode === "firebase" ? (
            <form
              className="hero-reveal-4 space-y-4"
              onSubmit={async (e) => {
                if (mode === "local") {
                  await onLocal(e);
                  return;
                }
                e.preventDefault();
                setSubmitting(true);
                try {
                  const res = await api("/api/auth/firebase", sessionSchema, {
                    method: "POST",
                    body: JSON.stringify({ email, password, mode: fbAction }),
                    onInvalid: push,
                  });
                  setToken(res.token);
                  await refresh();
                  triggerWelcomeSplash();
                  navigate("/summary");
                } catch (err) {
                  push(err instanceof Error ? err.message : "Firebase login failed");
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              <label className="block text-xs font-medium text-slate-600">
                Email address
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    type="email"
                    className="w-full rounded-[10px] border border-slate-200 bg-slate-50/60 py-2.5 pr-3.5 pl-10 text-base text-slate-900 focus:bg-white sm:text-sm"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                  />
                </div>
              </label>

              <label className="block text-xs font-medium text-slate-600">
                Password
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    className="w-full rounded-[10px] border border-slate-200 bg-slate-50/60 py-2.5 pr-10 pl-10 text-base text-slate-900 focus:bg-white sm:text-sm"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <button
                ref={ctaMag.ref}
                onPointerMove={ctaMag.onPointerMove}
                onPointerLeave={ctaMag.onPointerLeave}
                type="submit"
                disabled={submitting}
                className="magnetic-btn login-cta-sheen motion-btn-primary mt-2 w-full rounded-[10px] bg-[#2563eb] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#1d4ed8] disabled:opacity-50"
              >
                {submitting
                  ? "Signing in…"
                  : mode === "firebase" && fbAction === "signup"
                    ? "Create Firebase account →"
                    : "Sign in →"}
              </button>

              {mode === "firebase" ? (
                <div className="space-y-3 pt-1">
                  {fbApiKey && fbAuthDomain && (
                    <>
                      <div className="relative flex items-center py-1">
                        <div className="flex-grow border-t border-slate-200" />
                        <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-400">or</span>
                        <div className="flex-grow border-t border-slate-200" />
                      </div>
                      <button
                        type="button"
                        disabled={googleBusy}
                        onClick={() => void onGoogleSignIn()}
                        className="motion-btn flex w-full items-center justify-center gap-2 rounded-[10px] border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <span className="font-bold text-[#2563eb]">G</span>
                        {googleBusy ? "Connecting to Google…" : "Continue with Google"}
                      </button>
                    </>
                  )}
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => setFbAction((a) => (a === "signin" ? "signup" : "signin"))}
                      className="text-xs font-medium text-[#2563eb] hover:underline"
                    >
                      {fbAction === "signin"
                        ? "New here? Create a Firebase account"
                        : "Already have an account? Sign in"}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="pt-1 text-center text-xs text-slate-400">
                  Local dev: admin@local.dev / admin · qa@local.dev / qa
                </p>
              )}
            </form>
          ) : (
            <button
              ref={ctaMag.ref}
              onPointerMove={ctaMag.onPointerMove}
              onPointerLeave={ctaMag.onPointerLeave}
              type="button"
              onClick={() => void onOidc()}
              className="magnetic-btn login-cta-sheen motion-btn-primary w-full rounded-[10px] bg-[#2563eb] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1d4ed8]"
            >
              Sign in with SSO →
            </button>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5 text-xs">
            <Link to="/request-access" className="font-medium text-slate-600 underline hover:text-slate-900">
              Don&apos;t have access yet? Request access →
            </Link>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-[#2563eb]" />
              PKCE · Firebase
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
