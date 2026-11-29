import { cfg } from "../config.js";
import { loginLocal, resolveSubject } from "../auth/rbac.js";
import { exchangeOidcCode, oidcAuthorizeUrl } from "../auth/oidc.js";
import { issueSession } from "../auth/session.js";
import { listProjects } from "../db/catalog.js";
import { putAccessRequest, putActivity } from "../db/users.js";
import { sendMail } from "../email/mailer.js";
import { signInWithFirebasePassword, verifyFirebaseIdToken } from "../firebase/google-auth.js";
import { json } from "../http/context.js";
import { HttpError } from "../http/errors.js";
import {
  accessRequestSchema,
  firebaseAuthSchema,
  loginSchema,
  tokenExchangeSchema,
} from "../../shared/schemas.js";
import type { Router } from "../http/router.js";

export function registerAuthRoutes(router: Router): void {
  router.get("/api/auth/config", async (ctx) => {
    json(ctx, 200, {
      mode: cfg.AUTH_MODE,
      issuer: cfg.OIDC_ISSUER || undefined,
      clientId: cfg.OIDC_CLIENT_ID || undefined,
      authorizationUrl: oidcAuthorizeUrl(),
      redirectUri: cfg.OIDC_REDIRECT_URI || undefined,
      firebaseApiKey: cfg.AUTH_MODE === "firebase" ? cfg.FIREBASE_API_KEY || undefined : undefined,
      firebaseAuthDomain:
        cfg.AUTH_MODE === "firebase" && cfg.FIREBASE_PROJECT_ID
          ? `${cfg.FIREBASE_PROJECT_ID}.firebaseapp.com`
          : undefined,
    });
  }, { auth: false });

  router.post("/api/auth/login", async (ctx) => {
    const parsed = loginSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const user = await loginLocal(parsed.data.email, parsed.data.password);
    const token = issueSession(user);
    await putActivity(user.sub, "login", "local");
    json(ctx, 200, { token, user });
  }, { auth: false });

  router.post("/api/auth/token-exchange", async (ctx) => {
    const parsed = tokenExchangeSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const ident = await exchangeOidcCode(parsed.data);
    const user = await resolveSubject(ident);
    const token = issueSession(user);
    await putActivity(user.sub, "login", "oidc");
    json(ctx, 200, { token, user });
  }, { auth: false });

  router.post("/api/auth/firebase", async (ctx) => {
    const parsed = firebaseAuthSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const ident =
      "idToken" in parsed.data
        ? await verifyFirebaseIdToken(parsed.data.idToken)
        : await signInWithFirebasePassword(parsed.data);
    const user = await resolveSubject(ident);
    const token = issueSession(user);
    await putActivity(user.sub, "login", "firebase");
    json(ctx, 200, { token, user });
  }, { auth: false });

  router.get("/api/auth/me", async (ctx) => {
    json(ctx, 200, ctx.user);
  });

  router.get("/api/public/projects", async (ctx) => {
    const projects = await listProjects();
    json(ctx, 200, { projects: projects.map((p) => ({ id: p.id, name: p.name })) });
  }, { auth: false });

  router.post("/api/public/access-requests", async (ctx) => {
    const parsed = accessRequestSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const saved = await putAccessRequest(parsed.data);
    try {
      await sendMail(
        cfg.BOOTSTRAP_SUPERADMIN_EMAIL,
        `[QA Portal] Access request from ${parsed.data.name}`,
        `<p><strong>${parsed.data.name}</strong> (${parsed.data.email}) requested <strong>${parsed.data.requestType}</strong> access${parsed.data.targetProject ? ` for <code>${parsed.data.targetProject}</code>` : ""}.</p><p>${parsed.data.reason ?? ""}</p>`,
        `${parsed.data.name} (${parsed.data.email}) requested ${parsed.data.requestType} access. ${parsed.data.reason ?? ""}`,
      );
    } catch {
      /* SMTP may be offline in local dev */
    }
    json(ctx, 201, { ok: true, requestId: saved.requestId });
  }, { auth: false });

  router.post("/api/activity/ping", async (ctx) => {
    if (!ctx.user) throw new HttpError(401, "Unauthorized");
    await putActivity(ctx.user.sub, "ping", ctx.url.pathname);
    json(ctx, 200, { ok: true });
  });
}
