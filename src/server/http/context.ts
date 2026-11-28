import type { IncomingMessage, ServerResponse } from "node:http";
import type { PortalUser } from "../../shared/types.js";

export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  method: string;
  params: Record<string, string>;
  body: unknown;
  user?: PortalUser;
  rawBody: Buffer;
}

export function json(ctx: Ctx, status: number, payload: unknown): void {
  if (ctx.res.writableEnded) return;
  const body = JSON.stringify(payload);
  ctx.res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  ctx.res.end(body);
}

export function text(ctx: Ctx, status: number, payload: string, headers: Record<string, string> = {}): void {
  ctx.res.writeHead(status, {
    "content-type": "text/plain; charset=utf-8",
    ...headers,
  });
  ctx.res.end(payload);
}
