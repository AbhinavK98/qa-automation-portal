import { HttpError } from "../http/errors.js";

const ALLOWED = new Set(["api.github.com"]);

export function assertAllowedUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, "GitHub host not allowed");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new HttpError(400, "GitHub host not allowed");
  }
  const host = url.hostname.toLowerCase();
  if (ALLOWED.has(host)) return url;
  if (host.endsWith(".actions.githubusercontent.com")) return url;
  throw new HttpError(400, "GitHub host not allowed");
}

export async function guardedFetch(
  raw: string,
  init: RequestInit = {},
  maxRedirects = 5,
): Promise<Response> {
  let current = assertAllowedUrl(raw);
  let currentInit: RequestInit = { ...init, redirect: "manual" };

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const res = await fetch(current, currentInit);
    if (res.status < 300 || res.status >= 400) return res;
    const location = res.headers.get("location");
    if (!location) return res;
    const next = assertAllowedUrl(new URL(location, current).toString());
    if (next.host !== current.host && currentInit.headers) {
      const headers = new Headers(currentInit.headers);
      headers.delete("authorization");
      currentInit = { ...currentInit, headers };
    }
    current = next;
  }
  throw new HttpError(502, "GitHub host not allowed");
}
