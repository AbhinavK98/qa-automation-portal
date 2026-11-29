import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authConfigSchema, sessionSchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { createPkce, setToken } from "../lib/auth";
import { triggerWelcomeSplash } from "../components/WelcomeSplash";
import { useMagnetic, useTilt3d } from "../lib/motion3d";
import { ErrorBar, useNotify } from "../lib/notify";
import { useSession } from "../lib/session";

export function LoginPage() {
  const { push } = useNotify();
  const { refresh, user } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@local.dev");
  const [password, setPassword] = useState("admin");
  const [mode, setMode] = useState<"local" | "firebase" | "oidc">("local");
  const [fbAction, setFbAction] = useState<"signin" | "signup">("signin");
  const [fbApiKey, setFbApiKey] = useState<string | undefined>();
  const [fbAuthDomain, setFbAuthDomain] = useState<string | undefined>();
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authUrl, setAuthUrl] = useState<string | undefined>();
  const [clientId, setClientId] = useState<string | undefined>();
  const [redirectUri, setRedirectUri] = useState<string | undefined>();
  const cardTilt = useTilt3d<HTMLDivElement>(3);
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
      className="hero-ambient-stage stage-3d-wrap flex min-h-screen flex-col items-center justify-center p-6"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <ErrorBar />

      {/* Enterprise company badge */}
      <div
        style={{ "--card-index": 0 } as CSSProperties}
        className="enterprise-card specular-card motion-card-enter relative z-10 mb-6 flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-600"
      >
        <span
          className="inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white"
          style={{ backgroundColor: "var(--primary-blue)" }}
        >
          QA
        </span>
        <span>Self-Hosted Enterprise</span>
      </div>

      {/* Centered Enterprise Login Card */}
      <div
        ref={cardTilt.ref}
        onPointerMove={cardTilt.onPointerMove}
        onPointerLeave={cardTilt.onPointerLeave}
        className="enterprise-card-elevated specular-card tilt-3d-card motion-card-enter relative z-10 w-full p-6 text-center sm:p-10 md:px-10 md:py-12"
        style={{ maxWidth: "460px", "--card-index": 1 } as CSSProperties}
      >
        <h1
          className="font-bold tracking-tight"
          style={{ fontSize: "1.6rem", color: "var(--text-primary)" }}
        >
          QA Automation Portal
        </h1>
        <p
          className="mt-2"
          style={{
            color: "var(--text-secondary)",
            fontSize: "0.95rem",
            marginBottom: "32px",
          }}
        >
          Sign in to manage and run test automation workflows.
        </p>

        {mode === "local" || mode === "firebase" ? (
          <form
            className="space-y-3 text-left"
            onSubmit={async (e) => {
              if (mode === "local") {
                await onLocal(e);
                return;
              }
              e.preventDefault();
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
              }
            }}
          >
            <label className="block text-xs font-medium text-slate-600">
              Email
              <input
                className="mt-1 w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="block text-xs font-medium text-slate-600">
              Password
              <input
                type="password"
                className="mt-1 w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button
              ref={ctaMag.ref}
              onPointerMove={ctaMag.onPointerMove}
              onPointerLeave={ctaMag.onPointerLeave}
              type="submit"
              className="magnetic-btn motion-btn-primary mt-2 w-full rounded-[10px] bg-[#2563eb] px-5 py-3 text-sm font-medium text-white hover:bg-[#1d4ed8]"
            >
              {mode === "firebase" && fbAction === "signup"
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
                    className="text-xs text-[#2563eb] hover:underline"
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
            type="button"
            onClick={() => void onOidc()}
            className="motion-btn-primary w-full rounded-[10px] bg-[#2563eb] px-5 py-3 text-sm font-medium text-white hover:bg-[#1d4ed8]"
          >
            Sign in with SSO →
          </button>
        )}

        <p className="mt-5 text-xs" style={{ color: "var(--text-muted)" }}>
          You will be redirected to your OIDC provider for authentication.
        </p>

        <div className="mt-4">
          <Link
            to="/access-request"
            className="text-xs underline"
            style={{ color: "var(--text-secondary)" }}
          >
            Don&apos;t have access yet? Request access →
          </Link>
        </div>
      </div>

      <div
        className="mt-8 text-center uppercase"
        style={{
          fontSize: "10px",
          letterSpacing: "0.14em",
          color: "var(--text-muted)",
        }}
      >
        • OIDC • PKCE ENCRYPTED
      </div>
    </div>
  );
}
