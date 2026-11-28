import { consumeDownloadTicket, touchViewTicket } from "../reports/tickets.js";
import { parseCentralDirectory, readZipFile, reportRoot, REPORT_CSP, safeJoin, guessContentType } from "../reports/zip.js";
import { artifactKey, getObject } from "../storage/minio.js";
import type { Ctx } from "../http/context.js";
import { HttpError } from "../http/errors.js";
import type { Router } from "../http/router.js";

const cdCache = new Map<string, Awaited<ReturnType<typeof parseCentralDirectory>>>();

export function registerDownloadRoutes(router: Router): void {
  router.get("/api/downloads/artifacts/:ticket", async (ctx) => {
    const ticket = consumeDownloadTicket(ctx.params.ticket);
    const key = artifactKey(ticket.projectId, ticket.runId, ticket.artifactId);
    const buf = await getObject(key);
    ctx.res.writeHead(200, {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${ticket.artifactId}.zip"`,
      "content-length": buf.length,
    });
    ctx.res.end(buf);
  }, { auth: false });

  router.get("/api/reports/view/:ticket/*", async (ctx: Ctx) => {
    const ticket = touchViewTicket(ctx.params.ticket);
    let entries = cdCache.get(ticket.objectKey);
    if (!entries) {
      entries = await parseCentralDirectory(ticket.objectKey);
      cdCache.set(ticket.objectKey, entries);
    }
    const root = reportRoot(entries);
    const rel = ctx.params.wildcard || "index.html";
    const name = safeJoin(root, rel);
    const entry = entries.get(name);
    if (!entry) throw new HttpError(404, "Not found");
    const body = await readZipFile(ticket.objectKey, entry);
    ctx.res.writeHead(200, {
      "content-type": guessContentType(name),
      "content-security-policy": REPORT_CSP,
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=30",
    });
    ctx.res.end(body);
  }, { auth: false });
}
