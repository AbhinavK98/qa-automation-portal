import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { sessionSchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { getVerifier, setToken } from "../lib/auth";
import { triggerWelcomeSplash } from "../components/WelcomeSplash";
import { useNotify } from "../lib/notify";
import { useSession } from "../lib/session";

export function CallbackPage() {
  const navigate = useNavigate();
  const { push } = useNotify();
  const { refresh } = useSession();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const verifier = getVerifier();
    if (!code || !verifier) {
      navigate("/login");
      return;
    }
    void (async () => {
      try {
        const res = await api("/api/auth/token-exchange", sessionSchema, {
          method: "POST",
          body: JSON.stringify({
            code,
            codeVerifier: verifier,
            redirectUri: `${window.location.origin}/auth/callback`,
          }),
          onInvalid: push,
        });
        setToken(res.token);
        await refresh();
        triggerWelcomeSplash();
        navigate("/summary");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "SSO failed";
        push(msg);
        navigate(msg.includes("Unrecognized") ? "/no-access" : "/login");
      }
    })();
  }, [navigate, push, refresh]);

  return (
    <div className="grid min-h-screen place-items-center text-sm text-slate-500" style={{ backgroundColor: "var(--bg-canvas)" }}>
      Completing sign-in…
    </div>
  );
}
