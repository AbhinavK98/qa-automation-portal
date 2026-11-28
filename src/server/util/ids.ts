import { randomBytes, createHash } from "node:crypto";

export function newId(prefix = ""): string {
  const raw = randomBytes(12).toString("hex");
  return prefix ? `${prefix}_${raw}` : raw;
}

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function ttlEpoch(days: number): number {
  return Math.floor(Date.now() / 1000) + days * 24 * 60 * 60;
}
