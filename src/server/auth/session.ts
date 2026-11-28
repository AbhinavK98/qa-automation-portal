import { createHmac, timingSafeEqual } from "node:crypto";
import { cfg } from "../config.js";
import type { PortalUser } from "../../shared/types.js";
import { HttpError } from "../http/errors.js";

interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: PortalUser["role"];
  exp: number;
}

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function sign(data: string): string {
  return b64url(createHmac("sha256", cfg.SESSION_SECRET).update(data).digest());
}

export function issueSession(user: PortalUser): string {
  const payload: SessionPayload = {
    sub: user.sub,
    email: user.email,
    name: user.name,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
  };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

export function verifySession(token: string): SessionPayload {
  const [body, sig] = token.split(".");
  if (!body || !sig) throw new HttpError(401, "Unauthorized");
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new HttpError(401, "Unauthorized");
  }
  const json = Buffer.from(body.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  const payload = JSON.parse(json) as SessionPayload;
  if (payload.exp < Math.floor(Date.now() / 1000)) {
    throw new HttpError(401, "Unauthorized");
  }
  return payload;
}
