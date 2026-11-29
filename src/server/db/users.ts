import type { PortalUser, Role } from "../../shared/types.js";
import { newId, ttlEpoch } from "../util/ids.js";
import { getStore, tables } from "./index.js";

export async function putUser(user: PortalUser): Promise<void> {
  await getStore().put(tables().users, {
    PK: `USER#${user.sub}`,
    SK: "META",
    entity: "user",
    ...user,
    GSI1PK: `EMAIL#${user.email.toLowerCase()}`,
    GSI1SK: "USER",
  });
}

export async function getUserBySub(sub: string): Promise<PortalUser | undefined> {
  const item = await getStore().get(tables().users, `USER#${sub}`, "META");
  if (!item) return undefined;
  return {
    sub: String(item.sub),
    email: String(item.email),
    name: String(item.name),
    role: item.role as Role,
    projectIds: (item.projectIds as string[]) ?? [],
    active: item.active !== false,
  };
}

export async function getUserByEmail(email: string): Promise<PortalUser | undefined> {
  const items = await getStore().query(tables().users, {
    indexName: "GSI1",
    pk: `EMAIL#${email.toLowerCase()}`,
  });
  const item = items[0];
  if (!item) return undefined;
  return getUserBySub(String(item.sub));
}

export async function assignProject(sub: string, projectId: string): Promise<void> {
  await getStore().put(tables().users, {
    PK: `USER#${sub}`,
    SK: `PROJECT#${projectId}`,
    entity: "assignment",
    sub,
    projectId,
    GSI2PK: `PROJECT#${projectId}`,
    GSI2SK: `USER#${sub}`,
  });
}

export async function listAssignments(sub: string): Promise<string[]> {
  const items = await getStore().query(tables().users, {
    pk: `USER#${sub}`,
    skBeginsWith: "PROJECT#",
  });
  return items.map((i) => String(i.projectId));
}

export async function usersForProject(projectId: string): Promise<string[]> {
  const items = await getStore().query(tables().users, {
    indexName: "GSI2",
    pk: `PROJECT#${projectId}`,
  });
  return items.map((i) => String(i.sub));
}

export async function syncProjectAssignments(sub: string, nextProjectIds: string[]): Promise<void> {
  const existing = await listAssignments(sub);
  for (const pid of existing) {
    if (!nextProjectIds.includes(pid)) {
      await getStore().delete(tables().users, `USER#${sub}`, `PROJECT#${pid}`);
    }
  }
  for (const pid of nextProjectIds) {
    if (pid !== "*" && !existing.includes(pid)) {
      await assignProject(sub, pid);
    }
  }
}

export async function listUsers(): Promise<PortalUser[]> {
  const dir = await getStore().query(tables().users, { pk: "USERDIR", skBeginsWith: "USER#" });
  const out: PortalUser[] = [];
  for (const d of dir) {
    const u = await getUserBySub(String(d.sub));
    if (u) out.push(u);
  }
  return out;
}

export async function indexUserDirectory(user: PortalUser): Promise<void> {
  await getStore().put(tables().users, {
    PK: "USERDIR",
    SK: `USER#${user.sub}`,
    sub: user.sub,
    email: user.email,
  });
}

export async function putRunActor(runId: string, actorSub: string, projectId: string): Promise<void> {
  await getStore().put(tables().users, {
    PK: `RUN_ACTOR#${runId}`,
    SK: "META",
    entity: "run_actor",
    actorSub,
    projectId,
    ttl: ttlEpoch(30),
  });
}

export async function getRunActor(runId: string): Promise<string | undefined> {
  const item = await getStore().get(tables().users, `RUN_ACTOR#${runId}`, "META");
  return item ? String(item.actorSub) : undefined;
}

export async function putDispatchActor(dispatchId: string, actorSub: string, payload: unknown): Promise<void> {
  await getStore().put(tables().users, {
    PK: `DISPATCH_ACTOR#${dispatchId}`,
    SK: "-",
    entity: "dispatch_actor",
    actorSub,
    payload: JSON.stringify(payload),
  });
}

export async function putScheduleItem(item: Record<string, unknown>): Promise<void> {
  await getStore().put(tables().users, {
    PK: "SCHEDULE#ALL",
    SK: `SCHEDULE#${item.id}`,
    entity: "schedule",
    ...item,
  });
}

export async function listScheduleItems(): Promise<Record<string, unknown>[]> {
  return getStore().query(tables().users, {
    pk: "SCHEDULE#ALL",
    skBeginsWith: "SCHEDULE#",
  });
}

export async function getScheduleItem(id: string): Promise<Record<string, unknown> | undefined> {
  return getStore().get(tables().users, "SCHEDULE#ALL", `SCHEDULE#${id}`);
}

export async function deleteScheduleItem(id: string): Promise<void> {
  await getStore().delete(tables().users, "SCHEDULE#ALL", `SCHEDULE#${id}`);
}

export async function putActivity(sub: string, action: string, detail: string): Promise<void> {
  const timestamp = new Date().toISOString();
  await getStore().put(tables().users, {
    PK: `USER#${sub}`,
    SK: `ACTIVITY#${timestamp}`,
    entity: "activity",
    sub,
    timestamp,
    action,
    detail,
    GSI1PK: "ACTIVITY",
    GSI1SK: timestamp,
  });
}

export async function listActivity(limit = 100): Promise<
  { sub: string; timestamp: string; action: string; detail: string }[]
> {
  const items = await getStore().query(tables().users, {
    indexName: "GSI1",
    pk: "ACTIVITY",
  });
  return items
    .map((i) => ({
      sub: String(i.sub),
      timestamp: String(i.timestamp),
      action: String(i.action),
      detail: String(i.detail),
    }))
    .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
    .slice(0, limit);
}

export async function putAccessRequest(req: {
  requestType?: "PROJECT" | "ADMIN";
  targetProject?: string;
  forSelf?: boolean;
  email: string;
  name: string;
  beneficiaryName?: string;
  beneficiaryEmail?: string;
  reason?: string;
}) {
  const requestId = newId("req");
  const createdAt = new Date().toISOString();
  const status = "PENDING" as const;
  const item = {
    PK: `ACCESS_REQUEST#${requestId}`,
    SK: "META",
    requestId,
    requestType: req.requestType ?? "PROJECT",
    targetProject: req.targetProject ?? "",
    forSelf: req.forSelf ?? true,
    email: req.email,
    name: req.name,
    beneficiaryName: req.beneficiaryName ?? "",
    beneficiaryEmail: req.beneficiaryEmail ?? "",
    reason: req.reason ?? "",
    status,
    createdAt,
    GSI1PK: "ACCESS_REQUESTS",
    GSI1SK: `STATUS#${status}#${createdAt}`,
  };
  await getStore().put(tables().accessRequests, item);
  return item;
}

export async function listAccessRequests() {
  const [primaryItems, legacyItems] = await Promise.all([
    getStore().query(tables().accessRequests, {
      indexName: "GSI1",
      pk: "ACCESS_REQUESTS",
    }),
    getStore().query(tables().users, {
      indexName: "GSI1",
      pk: "ACCESS_REQUESTS",
    }),
  ]);
  const byId = new Map<string, Record<string, unknown>>();
  for (const item of [...legacyItems, ...primaryItems]) {
    byId.set(String(item.requestId), item);
  }
  return Array.from(byId.values())
    .map((i) => ({
      requestId: String(i.requestId),
      requestType: (i.requestType as "PROJECT" | "ADMIN") ?? "PROJECT",
      targetProject: i.targetProject ? String(i.targetProject) : undefined,
      forSelf: i.forSelf !== false,
      email: String(i.email),
      name: String(i.name),
      beneficiaryName: i.beneficiaryName ? String(i.beneficiaryName) : undefined,
      beneficiaryEmail: i.beneficiaryEmail ? String(i.beneficiaryEmail) : undefined,
      reason: String(i.reason ?? ""),
      status: (i.status as "PENDING" | "APPROVED" | "REJECTED") ?? "PENDING",
      createdAt: String(i.createdAt),
    }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function approveAccessRequest(requestId: string) {
  const item =
    (await getStore().get(tables().accessRequests, `ACCESS_REQUEST#${requestId}`, "META")) ??
    (await getStore().get(tables().users, `ACCESS_REQUEST#${requestId}`, "META"));
  if (!item) return undefined;
  const targetEmail =
    item.forSelf === false && item.beneficiaryEmail
      ? String(item.beneficiaryEmail)
      : String(item.email);
  const targetName =
    item.forSelf === false && item.beneficiaryName
      ? String(item.beneficiaryName)
      : String(item.name);
  const existing = await getUserByEmail(targetEmail);
  const user: PortalUser = existing ?? {
    sub: `invited-${targetEmail}`,
    email: targetEmail,
    name: targetName,
    role: item.requestType === "ADMIN" ? "admin" : "user",
    projectIds: item.targetProject ? [String(item.targetProject)] : [],
    active: true,
  };
  if (item.requestType === "ADMIN" && user.role === "user") {
    user.role = "admin";
  }
  if (item.targetProject && !user.projectIds.includes(String(item.targetProject))) {
    user.projectIds = [...user.projectIds, String(item.targetProject)];
    await assignProject(user.sub, String(item.targetProject));
  }
  await putUser(user);
  await indexUserDirectory(user);
  const updated = {
    ...item,
    status: "APPROVED",
    GSI1PK: "ACCESS_REQUESTS",
    GSI1SK: `STATUS#APPROVED#${String(item.createdAt)}`,
  };
  await getStore().put(tables().accessRequests, updated);
  return { request: updated, user };
}
