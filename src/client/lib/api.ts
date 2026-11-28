import type { ZodType, ZodTypeDef } from "zod";
import { getToken } from "./auth";

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  schema: ZodType<T, ZodTypeDef, unknown>,
  options: RequestInit & { onInvalid?: (msg: string) => void } = {},
): Promise<T> {
  const { onInvalid, ...init } = options;
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  const token = getToken();
  if (token) headers.set("authorization", `Bearer ${token}`);
  const res = await fetch(path, { ...init, headers });
  const text = await res.text();
  let json: unknown = undefined;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    const msg = "Server returned a non-JSON response";
    onInvalid?.(msg);
    throw new ApiError(msg);
  }
  if (!res.ok) {
    const err =
      json && typeof json === "object" && "error" in json
        ? String((json as { error: string }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(err);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const msg = "Invalid server response — payload did not match the expected schema";
    onInvalid?.(msg);
    throw new ApiError(msg);
  }
  return parsed.data;
}
