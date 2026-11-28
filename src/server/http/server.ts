import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { cfg } from "../config.js";
import { getUserBySub } from "../db/users.js";
import { verifySession } from "../auth/session.js";
import { json } from "./context.js";
import { toPublicError, HttpError } from "./errors.js";
import { readBody } from "./read-body.js";
import { Router } from "./router.js";
import { registerAuthRoutes } from "../routes/auth.js";
import { registerCatalogRoutes } from "../routes/catalog.js";
import { registerRunRoutes } from "../routes/runs.js";
import { registerScheduleRoutes } from "../routes/schedules.js";
import { registerAdminRoutes } from "../routes/admin.js";
import { registerDownloadRoutes } from "../routes/downloads.js";
import type { Ctx } from "./context.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".ico": "image/x-icon",
};

function cors(req: IncomingMessage, res: ServerResponse): boolean {
  const origin = req.headers.origin ?? "*";
  res.setHeader("access-control-allow-origin", origin);
  res.setHeader("access-control-allow-credentials", "true");
  res.setHeader("access-control-allow-headers", "authorization,content-type");
  res.setHeader("access-control-allow-methods", "GET,POST,PATCH,DELETE,OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return true;
  }
  return false;
}

function clientRoot(): string {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const prod = join(here, "../../client");
  const devHtml = join(process.cwd(), "src/client/index.html");
  if (existsSync(join(prod, "index.html"))) return prod;
  return existsSync(devHtml) ? join(process.cwd(), "src/client") : prod;
}

function serveStatic(urlPath: string, res: ServerResponse): boolean {
  const root = clientRoot();
  const safe = normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(root, safe === "/" ? "index.html" : safe);
  if (!filePath.startsWith(root)) return false;
  const target = existsSync(filePath) && statSync(filePath).isFile()
    ? filePath
    : join(root, "index.html");
  if (!existsSync(target)) return false;
  const type = MIME[extname(target)] ?? "application/octet-stream";
  res.writeHead(200, { "content-type": type });
  createReadStream(target).pipe(res);
  return true;
}

export function buildRouter(): Router {
  const router = new Router();
  router.get("/api/health", async (ctx) => {
    json(ctx, 200, { ok: true as const, service: "qa-automation-portal", time: new Date().toISOString() });
  }, { auth: false });
  registerDownloadRoutes(router);
  registerAuthRoutes(router);
  registerCatalogRoutes(router);
  registerRunRoutes(router);
  registerScheduleRoutes(router);
  registerAdminRoutes(router);
  return router;
}

async function authenticate(ctx: Ctx, required: boolean): Promise<void> {
  const header = String(ctx.req.headers.authorization ?? "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    if (required) throw new HttpError(401, "Unauthorized");
    return;
  }
  const session = verifySession(token);
  const user = await getUserBySub(session.sub);
  if (!user || !user.active) throw new HttpError(401, "Unauthorized");
  ctx.user = user.role === "superadmin" ? { ...user, projectIds: ["*"] } : user;
}

export function startHttpServer(port = cfg.PORT) {
  const router = buildRouter();
  const server = createServer(async (req, res) => {
    if (cors(req, res)) return;
    const host = req.headers.host ?? "localhost";
    const url = new URL(req.url ?? "/", `http://${host}`);
    const rawBody = req.method === "GET" || req.method === "HEAD" ? Buffer.alloc(0) : await readBody(req);
    let body: unknown = undefined;
    const ct = String(req.headers["content-type"] ?? "");
    if (rawBody.length && ct.includes("application/json")) {
      try {
        body = JSON.parse(rawBody.toString("utf8"));
      } catch {
        json({ req, res, url, method: req.method ?? "GET", params: {}, body: undefined, rawBody } as Ctx, 400, {
          error: "Invalid payload",
        });
        return;
      }
    }
    const ctx: Ctx = {
      req,
      res,
      url,
      method: (req.method ?? "GET").toUpperCase(),
      params: {},
      body,
      rawBody,
    };
    try {
      const route = router.match(ctx);
      if (route) {
        await authenticate(ctx, route.auth);
        await route.handler(ctx);
        return;
      }
      if (url.pathname.startsWith("/api/")) {
        throw new HttpError(404, "Not found");
      }
      if (!serveStatic(url.pathname, res)) {
        throw new HttpError(404, "Not found");
      }
    } catch (err) {
      const pub = toPublicError(err);
      json(ctx, pub.status, pub.body);
    }
  });
  server.listen(port, () => {
    process.stdout.write(`QA portal listening on :${port}\n`);
  });
  return server;
}
