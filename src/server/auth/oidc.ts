import { cfg } from "../config.js";
import { HttpError } from "../http/errors.js";

interface TokenResponse {
  access_token?: string;
  id_token?: string;
  token_type?: string;
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const parts = jwt.split(".");
  if (parts.length < 2 || !parts[1]) throw new HttpError(401, "Unauthorized");
  const json = Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString(
    "utf8",
  );
  return JSON.parse(json) as Record<string, unknown>;
}

export async function exchangeOidcCode(input: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<{ sub: string; email: string; name: string }> {
  if (cfg.AUTH_MODE !== "oidc" || !cfg.OIDC_ISSUER) {
    throw new HttpError(400, "OIDC is not configured");
  }
  const wellKnown = await fetch(`${cfg.OIDC_ISSUER}/.well-known/openid-configuration`);
  if (!wellKnown.ok) throw new HttpError(502, "OIDC is not configured");
  const disco = (await wellKnown.json()) as { token_endpoint?: string };
  if (!disco.token_endpoint) throw new HttpError(502, "OIDC is not configured");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: cfg.OIDC_CLIENT_ID,
    code: input.code,
    redirect_uri: input.redirectUri,
    code_verifier: input.codeVerifier,
  });
  if (cfg.OIDC_CLIENT_SECRET) body.set("client_secret", cfg.OIDC_CLIENT_SECRET);
  const res = await fetch(disco.token_endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new HttpError(401, "Unauthorized");
  const tokens = (await res.json()) as TokenResponse;
  const jwt = tokens.id_token ?? tokens.access_token;
  if (!jwt) throw new HttpError(401, "Unauthorized");
  const payload = decodeJwtPayload(jwt);
  const email = String(payload.email ?? payload.preferred_username ?? "");
  const sub = String(payload.sub ?? email);
  const name = String(payload.name ?? email);
  if (!sub || !email) throw new HttpError(401, "Unauthorized");
  return { sub, email, name };
}

export function oidcAuthorizeUrl(): string | undefined {
  if (!cfg.OIDC_ISSUER || !cfg.OIDC_CLIENT_ID) return undefined;
  return `${cfg.OIDC_ISSUER}/protocol/openid-connect/auth`;
}
