import { createSign, createVerify } from "node:crypto";
import { readFileSync } from "node:fs";
import { cfg } from "../config.js";
import { HttpError } from "../http/errors.js";

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedToken: { token: string; expiresAt: number } | undefined;
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | undefined;

export function loadServiceAccount(): ServiceAccount {
  if (cfg.FIREBASE_SERVICE_ACCOUNT_PATH) {
    const raw = readFileSync(cfg.FIREBASE_SERVICE_ACCOUNT_PATH, "utf8");
    const parsed = JSON.parse(raw) as ServiceAccount;
    return parsed;
  }
  if (!cfg.FIREBASE_PROJECT_ID || !cfg.FIREBASE_CLIENT_EMAIL || !cfg.FIREBASE_PRIVATE_KEY) {
    throw new HttpError(500, "Firebase is not configured");
  }
  return {
    project_id: cfg.FIREBASE_PROJECT_ID,
    client_email: cfg.FIREBASE_CLIENT_EMAIL,
    private_key: cfg.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  };
}

export function getFirebaseProjectId(): string {
  if (cfg.FIREBASE_PROJECT_ID) return cfg.FIREBASE_PROJECT_ID;
  return loadServiceAccount().project_id;
}

export async function getGoogleAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt - 60_000 > Date.now()) {
    return cachedToken.token;
  }
  const sa = loadServiceAccount();
  const now = Math.floor(Date.now() / 1000);
  const b64 = (v: string) => Buffer.from(v).toString("base64url");
  const header = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/devstorage.full_control",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  const sig = signer.sign(sa.private_key).toString("base64url");
  const assertion = `${unsigned}.${sig}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) throw new HttpError(502, "Failed to authenticate with Firebase");
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    token: body.access_token,
    expiresAt: Date.now() + body.expires_in * 1000,
  };
  return cachedToken.token;
}

async function getGoogleCerts(): Promise<Record<string, string>> {
  if (cachedCerts && cachedCerts.expiresAt > Date.now()) {
    return cachedCerts.certs;
  }
  const res = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
  );
  if (!res.ok) throw new HttpError(502, "Failed to load Firebase certificates");
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + 3_600_000 };
  return certs;
}

export async function verifyFirebaseIdToken(
  idToken: string,
): Promise<{ sub: string; email: string; name: string }> {
  const parts = idToken.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new HttpError(401, "Unauthorized");
  }
  const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as {
    kid?: string;
    alg?: string;
  };
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
    sub?: string;
    email?: string;
    name?: string;
    aud?: string;
    iss?: string;
    exp?: number;
  };
  const projectId = getFirebaseProjectId();
  const now = Math.floor(Date.now() / 1000);
  if (
    header.alg !== "RS256" ||
    !header.kid ||
    !payload.sub ||
    !payload.email ||
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    !payload.exp ||
    payload.exp <= now
  ) {
    throw new HttpError(401, "Unauthorized");
  }
  const certs = await getGoogleCerts();
  const cert = certs[header.kid];
  if (!cert) throw new HttpError(401, "Unauthorized");
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  if (!verifier.verify(cert, Buffer.from(parts[2], "base64url"))) {
    throw new HttpError(401, "Unauthorized");
  }
  return {
    sub: payload.sub,
    email: payload.email,
    name: payload.name ?? payload.email.split("@")[0] ?? payload.email,
  };
}

export async function signInWithFirebasePassword(input: {
  email: string;
  password: string;
  mode: "signin" | "signup";
}): Promise<{ sub: string; email: string; name: string }> {
  if (!cfg.FIREBASE_API_KEY) {
    throw new HttpError(400, "Firebase API key is not configured");
  }
  const op = input.mode === "signup" ? "accounts:signUp" : "accounts:signInWithPassword";
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/${op}?key=${encodeURIComponent(cfg.FIREBASE_API_KEY)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        returnSecureToken: true,
      }),
    },
  );
  if (!res.ok) {
    throw new HttpError(401, "Invalid credentials");
  }
  const data = (await res.json()) as {
    localId: string;
    email: string;
    displayName?: string;
  };
  return {
    sub: `fb-${data.localId}`,
    email: data.email,
    name: data.displayName || data.email.split("@")[0] || data.email,
  };
}
