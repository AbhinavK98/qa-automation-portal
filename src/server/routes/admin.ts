import { createHmac, timingSafeEqual } from "node:crypto";
import {
  inviteUserSchema,
  patchFeedbackStatusSchema,
  patchUserSchema,
} from "../../shared/schemas.js";
import { requireRole, upsertInvitedUser } from "../auth/rbac.js";
import { listProjects } from "../db/catalog.js";
import { listFeedback, updateFeedbackStatus } from "../db/feedback.js";
import {
  approveAccessRequest,
  getUserBySub,
  indexUserDirectory,
  listAccessRequests,
  listActivity,
  listUsers,
  putActivity,
  putRunActor,
  putUser,
  syncProjectAssignments,
} from "../db/users.js";
import { renderAccessApprovedEmail, sendMail } from "../email/mailer.js";
import { cfg } from "../config.js";
import { json, type Ctx } from "../http/context.js";
import { HttpError } from "../http/errors.js";
import type { Router } from "../http/router.js";
import { consumeMatchingDispatch } from "../github/pending.js";
import { presignGet } from "../storage/minio.js";

export function registerAdminRoutes(router: Router): void {
  router.get("/api/admin/users", async (ctx) => {
    requireRole(ctx.user!, ["admin", "superadmin"]);
    json(ctx, 200, { users: await listUsers() });
  });

  router.post("/api/admin/users", async (ctx) => {
    const parsed = inviteUserSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const user = await upsertInvitedUser({ ...parsed.data, actor: ctx.user! });
    json(ctx, 201, user);
  });

  router.patch("/api/admin/users", async (ctx) => {
    requireRole(ctx.user!, ["admin", "superadmin"]);
    const parsed = patchUserSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const existing = await getUserBySub(parsed.data.sub);
    if (!existing) throw new HttpError(404, "Not found");
    if (
      ctx.user!.role !== "superadmin" &&
      (existing.role === "superadmin" || parsed.data.role === "superadmin")
    ) {
      throw new HttpError(403, "Forbidden");
    }
    const next = {
      ...existing,
      role: parsed.data.role ?? existing.role,
      active: parsed.data.active ?? existing.active,
      name: parsed.data.name ?? existing.name,
      projectIds: parsed.data.projectIds ?? existing.projectIds,
    };
    await putUser(next);
    await indexUserDirectory(next);
    if (parsed.data.projectIds) {
      await syncProjectAssignments(next.sub, next.projectIds);
    }
    await putActivity(ctx.user!.sub, "patch_user", next.sub);
    json(ctx, 200, next);
  });

  router.get("/api/admin/activity", async (ctx) => {
    requireRole(ctx.user!, ["superadmin"]);
    json(ctx, 200, { events: await listActivity(200) });
  });

  router.get("/api/admin/access-requests", async (ctx) => {
    requireRole(ctx.user!, ["admin", "superadmin"]);
    json(ctx, 200, { requests: await listAccessRequests() });
  });

  router.post("/api/admin/access-requests/:id/approve", async (ctx) => {
    requireRole(ctx.user!, ["admin", "superadmin"]);
    const res = await approveAccessRequest(ctx.params.id);
    if (!res) throw new HttpError(404, "Not found");
    await putActivity(ctx.user!.sub, "approve_access_request", ctx.params.id);
    const mail = renderAccessApprovedEmail({
      name: res.user.name,
      role: res.user.role,
      targetProject: res.user.projectIds[0],
    });
    await sendMail(res.user.email, mail.subject, mail.html, mail.text);
    json(ctx, 200, { ok: true, user: res.user });
  });

  router.get("/api/admin/feedback", async (ctx) => {
    requireRole(ctx.user!, ["admin", "superadmin"]);
    const q = (ctx.url.searchParams.get("q") ?? "").trim().toLowerCase();
    const category = ctx.url.searchParams.get("category") ?? "";
    const status = ctx.url.searchParams.get("status") ?? "";
    const priority = ctx.url.searchParams.get("priority") ?? "";
    const items = await listFeedback();
    const filtered = items.filter((item) => {
      if (category && category !== "All" && item.category !== category) return false;
      if (status && status !== "All" && item.status !== status) return false;
      if (priority && priority !== "All" && item.priority !== priority) return false;
      if (q) {
        const hay = `${item.userName ?? ""} ${item.userEmail ?? ""} ${item.userSub} ${item.note} ${item.pageRoute ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const withUrls = [];
    for (const item of filtered) {
      withUrls.push({
        ...item,
        screenshotUrl: item.screenshotKey ? await presignGet(item.screenshotKey, 120) : undefined,
      });
    }
    json(ctx, 200, { items: withUrls });
  });

  router.patch("/api/admin/feedback/:id/status", async (ctx) => {
    requireRole(ctx.user!, ["superadmin"]);
    const parsed = patchFeedbackStatusSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const updated = await updateFeedbackStatus(ctx.params.id, parsed.data);
    if (!updated) throw new HttpError(404, "Not found");
    await putActivity(ctx.user!.sub, "feedback_status", `${ctx.params.id} -> ${parsed.data.status}`);
    if (updated.wantsEmailFollowup && updated.userEmail && parsed.data.status === "RESOLVED") {
      try {
        await sendMail(
          updated.userEmail,
          `[QA Portal] Your feedback (${updated.category}) was resolved`,
          `<p>Status: <strong>${updated.status}</strong></p><p>${parsed.data.adminNote ?? "Marked as resolved by an administrator."}</p>`,
          `Status: ${updated.status}. ${parsed.data.adminNote ?? ""}`,
        );
      } catch {
        /* ignore SMTP offline */
      }
    }
    json(ctx, 200, updated);
  });

  router.post("/api/webhooks/github", async (ctx: Ctx) => {
    const sig = String(ctx.req.headers["x-hub-signature-256"] ?? "");
    const expected = `sha256=${createHmac("sha256", cfg.GITHUB_WEBHOOK_SECRET).update(ctx.rawBody).digest("hex")}`;
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new HttpError(401, "Webhook signature invalid");
    }
    const payload = ctx.body as {
      action?: string;
      workflow_run?: { id: number; event?: string; actor?: { login?: string } };
      repository?: { name?: string; owner?: { login?: string } };
    };
    const run = payload.workflow_run;
    if (run?.event === "workflow_dispatch" && run.actor?.login?.endsWith("[bot]")) {
      const repoName = String(payload.repository?.name ?? "");
      const repoOwner = String(payload.repository?.owner?.login ?? "");
      const projects = await listProjects();
      const matched = projects.find(
        (p) => p.repoName === repoName && (!repoOwner || p.repoOwner === repoOwner),
      );
      const pending = consumeMatchingDispatch(matched?.id ?? repoName);
      if (pending) await putRunActor(String(run.id), pending.userSub, pending.projectId);
    }
    json(ctx, 200, { ok: true });
  }, { auth: false });
}
