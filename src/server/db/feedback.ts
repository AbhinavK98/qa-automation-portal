import { newId } from "../util/ids.js";
import { getStore, tables } from "./index.js";

export type FeedbackStatus = "NEW" | "REVIEWED" | "RESOLVED";
export type FeedbackPriority = "Low" | "Medium" | "High" | "Critical";

export interface FeedbackRecord {
  id: string;
  userSub: string;
  userName?: string;
  userEmail?: string;
  category: string;
  priority: FeedbackPriority;
  pageRoute?: string;
  userAgent?: string;
  wantsEmailFollowup: boolean;
  status: FeedbackStatus;
  adminNote?: string;
  resolvedAt?: string;
  rating: number;
  note: string;
  screenshotKey?: string;
  createdAt: string;
}

function mapFeedback(i: Record<string, unknown>): FeedbackRecord {
  return {
    id: String(i.id ?? i.feedbackId ?? ""),
    userSub: String(i.userSub ?? i.userId ?? ""),
    userName: i.userName ? String(i.userName) : undefined,
    userEmail: i.userEmail ? String(i.userEmail) : undefined,
    category: String(i.category ?? "General"),
    priority: (i.priority as FeedbackPriority) ?? "Medium",
    pageRoute: i.pageRoute ? String(i.pageRoute) : undefined,
    userAgent: i.userAgent ? String(i.userAgent) : undefined,
    wantsEmailFollowup: Boolean(i.wantsEmailFollowup),
    status: (i.status as FeedbackStatus) ?? "NEW",
    adminNote: i.adminNote ? String(i.adminNote) : undefined,
    resolvedAt: i.resolvedAt ? String(i.resolvedAt) : undefined,
    rating: Number(i.rating ?? 5),
    note: String(i.note ?? i.message ?? ""),
    screenshotKey: i.screenshotKey ? String(i.screenshotKey) : undefined,
    createdAt: String(i.createdAt),
  };
}

export async function createFeedback(input: {
  userSub: string;
  userName?: string;
  userEmail?: string;
  category?: string;
  priority?: FeedbackPriority;
  pageRoute?: string;
  userAgent?: string;
  wantsEmailFollowup?: boolean;
  rating: number;
  note: string;
  screenshotKey?: string;
}): Promise<FeedbackRecord> {
  const id = newId("fb");
  const createdAt = new Date().toISOString();
  const status: FeedbackStatus = "NEW";
  const record: FeedbackRecord = {
    id,
    userSub: input.userSub,
    userName: input.userName,
    userEmail: input.userEmail,
    category: input.category ?? "General",
    priority: input.priority ?? "Medium",
    pageRoute: input.pageRoute,
    userAgent: input.userAgent,
    wantsEmailFollowup: Boolean(input.wantsEmailFollowup),
    status,
    rating: input.rating,
    note: input.note,
    screenshotKey: input.screenshotKey,
    createdAt,
  };
  await getStore().put(tables().feedback, {
    PK: `FEEDBACK#${id}`,
    SK: "META",
    feedbackId: id,
    userId: input.userSub,
    ...record,
    GSI1PK: `USER#${input.userSub}#FEEDBACK`,
    GSI1SK: createdAt,
    GSI2PK: "FEEDBACK#ALL",
    GSI2SK: `STATUS#${status}#${createdAt}`,
  });
  return record;
}

export async function listFeedback(): Promise<FeedbackRecord[]> {
  const items = await getStore().query(tables().feedback, {
    indexName: "GSI2",
    pk: "FEEDBACK#ALL",
  });
  return items.map(mapFeedback).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function listMyFeedback(sub: string): Promise<FeedbackRecord[]> {
  const items = await getStore().query(tables().feedback, {
    indexName: "GSI1",
    pk: `USER#${sub}#FEEDBACK`,
  });
  return items.map(mapFeedback).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function updateFeedbackStatus(
  id: string,
  patch: { status: FeedbackStatus; adminNote?: string },
): Promise<FeedbackRecord | undefined> {
  const existing = await getStore().get(tables().feedback, `FEEDBACK#${id}`, "META");
  if (!existing) return undefined;
  const resolvedAt =
    patch.status === "RESOLVED"
      ? new Date().toISOString()
      : existing.resolvedAt
        ? String(existing.resolvedAt)
        : undefined;
  const next = {
    ...existing,
    status: patch.status,
    adminNote: patch.adminNote ?? existing.adminNote,
    resolvedAt,
    GSI2PK: "FEEDBACK#ALL",
    GSI2SK: `STATUS#${patch.status}#${String(existing.createdAt)}`,
  };
  await getStore().put(tables().feedback, next);
  return mapFeedback(next);
}

export async function putAppReview(sub: string, rating: number): Promise<{ rating: number; updatedAt: string }> {
  const updatedAt = new Date().toISOString();
  await getStore().put(tables().feedback, {
    PK: `USER#${sub}`,
    SK: "APP_REVIEW",
    userSub: sub,
    rating,
    updatedAt,
    GSI1PK: "APP_REVIEW#ALL",
    GSI1SK: updatedAt,
  });
  return { rating, updatedAt };
}

export async function getAppReview(sub: string): Promise<{ rating: number; updatedAt: string } | undefined> {
  const item = await getStore().get(tables().feedback, `USER#${sub}`, "APP_REVIEW");
  if (!item) return undefined;
  return { rating: Number(item.rating), updatedAt: String(item.updatedAt) };
}

export async function listAppReviews(): Promise<{ rating: number; updatedAt: string }[]> {
  const items = await getStore().query(tables().feedback, {
    indexName: "GSI1",
    pk: "APP_REVIEW#ALL",
  });
  return items.map((i) => ({ rating: Number(i.rating), updatedAt: String(i.updatedAt) }));
}
