import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { cfg, mockGithub } from "../config.js";
import { LruTtlCache } from "../util/cache.js";
import { guardedFetch } from "./ssrf.js";
import { HttpError } from "../http/errors.js";

const tokenCache = new LruTtlCache<{ token: string; expiresAt: number }>(32);

function loadPrivateKey(): string {
  if (cfg.GITHUB_APP_PRIVATE_KEY) {
    return cfg.GITHUB_APP_PRIVATE_KEY.replace(/\\n/g, "\n");
  }
  if (cfg.GITHUB_APP_PRIVATE_KEY_PATH) {
    return readFileSync(cfg.GITHUB_APP_PRIVATE_KEY_PATH, "utf8");
  }
  return "";
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function createAppJwt(): string {
  const key = loadPrivateKey();
  if (!key || !cfg.GITHUB_APP_ID) {
    throw new HttpError(500, "GitHub App is not configured");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url(
    JSON.stringify({ iat: now - 60, exp: now + 9 * 60, iss: cfg.GITHUB_APP_ID }),
  );
  const data = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(data);
  const sig = signer.sign(key);
  return `${data}.${b64url(sig)}`;
}

export async function getInstallationToken(installationId: string): Promise<string> {
  if (mockGithub) return "mock-installation-token";
  const cached = tokenCache.get(installationId);
  if (cached && cached.expiresAt - 60_000 > Date.now()) return cached.token;
  const jwt = createAppJwt();
  const res = await guardedFetch(
    `https://api.github.com/app/installations/${installationId}/access_tokens`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${jwt}`,
        accept: "application/vnd.github+json",
        "user-agent": "qa-automation-portal",
      },
    },
  );
  if (!res.ok) throw new HttpError(502, "GitHub host not allowed");
  const body = (await res.json()) as { token: string; expires_at: string };
  const expiresAt = Date.parse(body.expires_at);
  tokenCache.set(installationId, { token: body.token, expiresAt }, expiresAt - Date.now());
  return body.token;
}
