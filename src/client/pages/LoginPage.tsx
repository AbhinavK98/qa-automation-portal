import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { CheckCircle2, Eye, EyeOff, Lock, Mail, Play, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { authConfigSchema, sessionSchema } from "../../shared/schemas";
import { triggerWelcomeSplash } from "../components/WelcomeSplash";
import { api } from "../lib/api";
import { createPkce, setToken } from "../lib/auth";
import { cn } from "../lib/cn";
import { useMagnetic, useTilt3d } from "../lib/motion3d";
import { ErrorBar, useNotify } from "../lib/notify";
import { useSession } from "../lib/session";

export function LoginPage() {
  const { push } = useNotify();
  const { refresh, user } = useSession();
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("admin@local.dev");
  const [password, setPassword] = useState("admin");
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<"local" | "firebase" | "oidc">("local");
  const [fbApiKey, setFbApiKey] = useState<string | undefined>();
  const [fbAuthDomain, setFbAuthDomain] = useState<string | undefined>();
  const [googleBusy, setGoogleBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authUrl, setAuthUrl] = useState<string | undefined>();
  const [clientId, setClientId] = useState<string | undefined>();
  const [redirectUri, setRedirectUri] = useState<string | undefined>();

  const signInMag = useMagnetic<HTMLButtonElement>(4);
  const signUpMag = useMagnetic<HTMLButtonElement>(4);
  const model3d = useTilt3d<HTMLDivElement>(14);

  useEffect(() => {
    void api("/api/auth/config", authConfigSchema, { onInvalid: push }).then((cfg) => {
      setMode(cfg.mode);
      setAuthUrl(cfg.authorizationUrl);
      setClientId(cfg.clientId);
      setRedirectUri(cfg.redirectUri);
      setFbApiKey(cfg.firebaseApiKey);
      setFbAuthDomain(cfg.firebaseAuthDomain);
      if (cfg.mode === "firebase") {
        setEmail("");
        setPassword("");
      }
    });
  }, [push]);

  useEffect(() => {
    if (user) navigate("/summary");
  }, [user, navigate]);

  async function handleAuthSubmit(e: React.FormEvent, action: "signin" | "signup") {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === "local") {
        const res = await api("/api/auth/login", sessionSchema, {
          method: "POST",
          body: JSON.stringify({ email, password }),
          onInvalid: push,
        });
        setToken(res.token);
      } else {
        const res = await api("/api/auth/firebase", sessionSchema, {
          method: "POST",
          body: JSON.stringify({ email, password, mode: action }),
          onInvalid: push,
        });
        setToken(res.token);
      }
      await refresh();
      triggerWelcomeSplash();
      navigate("/summary");
    } catch (err) {
      push(err instanceof Error ? err.message : "Authentication failed");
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

  const showGoogle = mode === "firebase" && Boolean(fbApiKey && fbAuthDomain);

  return (
    <div
      className="hero-ambient-stage stage-3d-wrap flex min-h-screen items-center justify-center p-4 sm:p-6"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <ErrorBar />

      {/* Main Dual-Mode Auth Card */}
      <div
        style={{ "--card-index": 0 } as CSSProperties}
        className="enterprise-card-elevated specular-card motion-card-enter relative z-10 w-full max-w-[920px] overflow-hidden rounded-[22px] bg-white lg:min-h-[580px]"
      >
        {/* Mobile Segmented Switcher (< lg) */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 pt-5 pb-4 lg:hidden">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#2563eb] text-xs font-bold text-white">
              QA
            </span>
            <span className="text-sm font-semibold text-slate-900">QA Portal</span>
          </div>
          {mode !== "oidc" && (
            <div className="flex rounded-full bg-slate-100 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => setIsSignUp(false)}
                className={cn(
                  "ui-pill rounded-full px-3 py-1",
                  !isSignUp ? "bg-white text-[#2563eb] shadow-xs" : "text-slate-500",
                )}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setIsSignUp(true)}
                className={cn(
                  "ui-pill rounded-full px-3 py-1",
                  isSignUp ? "bg-white text-[#2563eb] shadow-xs" : "text-slate-500",
                )}
              >
                Sign Up
              </button>
            </div>
          )}
        </div>

        {/* Desktop & Mobile Forms Container */}
        <div className="relative lg:h-[580px]">
          {/* SIGN IN PANEL (Left on desktop) */}
          <div
            className={cn(
              "flex flex-col justify-center p-6 sm:p-10 lg:absolute lg:top-0 lg:left-0 lg:h-full lg:w-1/2 lg:p-12",
              "auth-panel-transition",
              isSignUp
                ? "hidden lg:flex lg:pointer-events-none lg:translate-x-[20%] lg:opacity-0"
                : "flex lg:translate-x-0 lg:opacity-100",
            )}
          >
            <div className="mb-6 hidden items-center gap-2.5 lg:flex">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#2563eb] text-xs font-bold text-white shadow-sm">
                QA
              </span>
              <span className="text-sm font-semibold text-slate-900">QA Automation Portal</span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Sign in</h1>
            <p className="mt-1 mb-6 text-xs text-slate-500">
              Access your Playwright suites, live runs, and Allure reports.
            </p>

            {showGoogle && (
              <>
                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={() => void onGoogleSignIn()}
                  className="ui-pill flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50"
                >
                  <span className="font-bold text-[#2563eb]">G</span>
                  {googleBusy ? "Connecting to Google…" : "Continue with Google"}
                </button>
                <div className="relative my-4 flex items-center">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-400">or use email</span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>
              </>
            )}

            {mode === "oidc" ? (
              <button
                ref={signInMag.ref}
                onPointerMove={signInMag.onPointerMove}
                onPointerLeave={signInMag.onPointerLeave}
                type="button"
                onClick={() => void onOidc()}
                className="magnetic-btn login-cta-sheen motion-btn-primary w-full rounded-xl bg-[#2563eb] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1d4ed8]"
              >
                Sign in with SSO →
              </button>
            ) : (
              <form className="space-y-3.5" onSubmit={(e) => void handleAuthSubmit(e, "signin")}>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    type="email"
                    placeholder="Email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-3.5 pl-10 text-base text-slate-900 focus:bg-white sm:text-sm"
                  />
                </div>

                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-10 pl-10 text-base text-slate-900 focus:bg-white sm:text-sm"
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

                <button
                  ref={signInMag.ref}
                  onPointerMove={signInMag.onPointerMove}
                  onPointerLeave={signInMag.onPointerLeave}
                  type="submit"
                  disabled={submitting}
                  className="magnetic-btn login-cta-sheen motion-btn-primary w-full rounded-xl bg-[#2563eb] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#1d4ed8] disabled:opacity-50"
                >
                  {submitting ? "Signing in…" : "Sign In →"}
                </button>
              </form>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <Link to="/request-access" className="font-medium text-slate-600 underline hover:text-slate-900">
                Request access →
              </Link>
              <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider">
                <ShieldCheck className="h-3.5 w-3.5 text-[#2563eb]" />
                PKCE Encrypted
              </span>
            </div>
          </div>

          {/* SIGN UP PANEL (Right on desktop) */}
          <div
            className={cn(
              "flex flex-col justify-center p-6 sm:p-10 lg:absolute lg:top-0 lg:right-0 lg:h-full lg:w-1/2 lg:p-12",
              "auth-panel-transition",
              isSignUp
                ? "flex lg:translate-x-0 lg:opacity-100"
                : "hidden lg:flex lg:pointer-events-none lg:-translate-x-[20%] lg:opacity-0",
            )}
          >
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Create Account</h1>
            <p className="mt-1 mb-6 text-xs text-slate-500">
              Register with Firebase Auth to start running Playwright suites.
            </p>

            {showGoogle && (
              <>
                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={() => void onGoogleSignIn()}
                  className="ui-pill flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50"
                >
                  <span className="font-bold text-[#2563eb]">G</span>
                  {googleBusy ? "Connecting to Google…" : "Sign up with Google"}
                </button>
                <div className="relative my-4 flex items-center">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-400">or use email</span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>
              </>
            )}

            {mode === "local" ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                Local dev mode uses seeded accounts (`admin@local.dev` / `qa@local.dev`).{" "}
                <Link to="/request-access" className="font-semibold text-[#2563eb] underline">
                  Request access →
                </Link>
              </div>
            ) : (
              <form className="space-y-3.5" onSubmit={(e) => void handleAuthSubmit(e, "signup")}>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    type="text"
                    placeholder="Full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-3.5 pl-10 text-base text-slate-900 focus:bg-white sm:text-sm"
                  />
                </div>

                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    type="email"
                    placeholder="Work email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-3.5 pl-10 text-base text-slate-900 focus:bg-white sm:text-sm"
                  />
                </div>

                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    minLength={6}
                    type={showPassword ? "text" : "password"}
                    placeholder="Password (min 6 chars)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-10 pl-10 text-base text-slate-900 focus:bg-white sm:text-sm"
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

                <button
                  ref={signUpMag.ref}
                  onPointerMove={signUpMag.onPointerMove}
                  onPointerLeave={signUpMag.onPointerLeave}
                  type="submit"
                  disabled={submitting}
                  className="magnetic-btn login-cta-sheen motion-btn-primary w-full rounded-xl bg-[#2563eb] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#1d4ed8] disabled:opacity-50"
                >
                  {submitting ? "Creating account…" : "Sign Up →"}
                </button>
              </form>
            )}
          </div>

          {/* SLIDING 3D OVERLAY PANEL (Desktop only: glides between right and left) */}
          <div
            onPointerMove={model3d.onPointerMove}
            onPointerLeave={model3d.onPointerLeave}
            className={cn(
              "auth-overlay-transition auth-3d-stage pointer-events-auto absolute top-0 left-1/2 z-20 hidden h-full w-1/2 overflow-hidden bg-gradient-to-br from-[#0f172a] via-[#1e3a8a] to-[#2563eb] text-white lg:block",
              isSignUp ? "-translate-x-full" : "translate-x-0",
            )}
          >
            {/* Ambient Orbs & Orbital Ring inside Sliding Overlay */}
            <div className="login-orb-1 motion-loop pointer-events-none absolute -top-16 -left-16 h-64 w-64 rounded-full bg-blue-400/25 blur-3xl" />
            <div className="login-orb-2 motion-loop pointer-events-none absolute -right-14 bottom-10 h-72 w-72 rounded-full bg-cyan-300/20 blur-3xl" />
            <div className="orbit-ring-slow motion-loop pointer-events-none absolute top-1/2 left-1/2 -mt-52 -ml-52 h-[416px] w-[416px] rounded-full border border-dashed border-white/15" />

            <div className="relative z-10 flex h-full flex-col items-center justify-between p-9 text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-blue-200" />
                <span>Interactive 3D Workspace</span>
              </div>

              {/* Hover-Reactive 3D Layered Model */}
              <div
                ref={model3d.ref}
                className="auth-3d-model tilt-3d-card relative my-4 w-full max-w-[300px] rounded-2xl border border-white/20 bg-white/10 p-5 text-left shadow-2xl backdrop-blur-md"
              >
                {/* Layer 1: Background Grid Glow */}
                <div className="auth-3d-layer-1 flex items-center justify-between text-[11px] text-blue-100/85">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                    <span className="motion-badge-live motion-loop h-2 w-2 rounded-full bg-emerald-400" />
                    Playwright Engine
                  </span>
                  <span className="font-mono text-[10px] text-blue-200">v1.49</span>
                </div>

                {/* Layer 2: Elevated Execution Card */}
                <div className="auth-3d-layer-2 mt-3 rounded-xl border border-white/20 bg-slate-900/50 p-3 shadow-lg">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-white">
                      <Play className="h-3 w-3 fill-emerald-400 text-emerald-400" />
                      Smoke Suite
                    </span>
                    <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                      100% PASS
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div className="motion-skeleton motion-loop h-full w-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300" />
                  </div>
                </div>

                {/* Layer 3: Floating Allure & Auth Chip */}
                <div className="auth-3d-layer-3 mt-3 flex items-center justify-between rounded-xl border border-white/20 bg-white/15 px-3 py-2 text-[11px] shadow-lg backdrop-blur-md">
                  <span className="inline-flex items-center gap-1.5 font-medium text-white">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                    Allure Stream
                  </span>
                  <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px] text-white">
                    206 Range
                  </span>
                </div>

                {/* Layer 4: Floating 3D QA Core Badge */}
                <div className="auth-3d-layer-4 pointer-events-none absolute -top-4 -right-4 flex h-11 w-11 items-center justify-center rounded-xl border border-white/30 bg-gradient-to-br from-blue-400 to-indigo-600 text-xs font-bold text-white shadow-xl">
                  QA
                </div>
              </div>

              {isSignUp ? (
                <div key="overlay-signin" className="tab-content-enter space-y-3">
                  <h2 className="text-xl font-bold">Welcome Back!</h2>
                  <p className="mx-auto max-w-xs text-xs leading-relaxed text-blue-100/85">
                    Already have an account? Sign in to monitor live GitHub Actions runs and inspect Allure reports.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsSignUp(false)}
                    className="ui-pill mt-1 rounded-full border border-white/60 bg-white/10 px-7 py-2 text-xs font-semibold tracking-wide text-white backdrop-blur-sm hover:bg-white hover:text-[#1e3a8a]"
                  >
                    ← Sign In
                  </button>
                </div>
              ) : (
                <div key="overlay-signup" className="tab-content-enter space-y-3">
                  <h2 className="text-xl font-bold">Hello, QA Engineer!</h2>
                  <p className="mx-auto max-w-xs text-xs leading-relaxed text-blue-100/85">
                    New to the portal? Create your account and start orchestrating Playwright suites in 3D.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsSignUp(true)}
                    className="ui-pill mt-1 rounded-full border border-white/60 bg-white/10 px-7 py-2 text-xs font-semibold tracking-wide text-white backdrop-blur-sm hover:bg-white hover:text-[#1e3a8a]"
                  >
                    Sign Up →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
