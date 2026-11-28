import { randomBytes } from "node:crypto";
import { HttpError } from "../http/errors.js";

interface DownloadTicket {
  kind: "download";
  projectId: string;
  runId: string;
  artifactId: string;
  expiresAt: number;
  used: boolean;
}

interface ViewTicket {
  kind: "view";
  projectId: string;
  runId: string;
  artifactId: string;
  objectKey: string;
  expiresAt: number;
}

const downloads = new Map<string, DownloadTicket>();
const views = new Map<string, ViewTicket>();

function token(): string {
  return randomBytes(24).toString("hex");
}

export function issueDownloadTicket(input: {
  projectId: string;
  runId: string;
  artifactId: string;
}): string {
  const id = token();
  downloads.set(id, { kind: "download", ...input, expiresAt: Date.now() + 60_000, used: false });
  return id;
}

export function consumeDownloadTicket(id: string): DownloadTicket {
  const t = downloads.get(id);
  if (!t || t.used || t.expiresAt < Date.now()) {
    throw new HttpError(404, "Ticket expired or already used");
  }
  t.used = true;
  downloads.delete(id);
  return t;
}

export function issueViewTicket(input: {
  projectId: string;
  runId: string;
  artifactId: string;
  objectKey: string;
}): string {
  const id = token();
  views.set(id, { kind: "view", ...input, expiresAt: Date.now() + 30 * 60_000 });
  return id;
}

export function touchViewTicket(id: string): ViewTicket {
  const t = views.get(id);
  if (!t || t.expiresAt < Date.now()) {
    throw new HttpError(404, "Ticket expired or already used");
  }
  t.expiresAt = Date.now() + 30 * 60_000;
  return t;
}
