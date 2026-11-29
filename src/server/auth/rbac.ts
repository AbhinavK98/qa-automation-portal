import { scryptSync, timingSafeEqual } from "node:crypto";
import type { PortalUser, Project } from "../../shared/types.js";
import { cfg } from "../config.js";
import {
  assignProject,
  getUserByEmail,
  getUserBySub,
  indexUserDirectory,
  listAssignments,
  putActivity,
  putUser,
} from "../db/users.js";
import { getStore, tables } from "../db/index.js";
import { getProjectRecord } from "../db/catalog.js";
import { HttpError } from "../http/errors.js";

function localPasswordOk(email: string, password: string): boolean {
  for (const entry of cfg.LOCAL_DEV_USERS.split(",")) {
    const [e, pw] = entry.split(":");
    if (e === email && pw === password) return true;
  }
  return false;
}

export async function loginLocal(email: string, password: string): Promise<PortalUser> {
  if (cfg.AUTH_MODE !== "local") throw new HttpError(400, "Local auth is disabled");
  if (!localPasswordOk(email, password)) throw new HttpError(401, "Invalid credentials");
  const user = await resolveSubject({ sub: `local-${email}`, email, name: email.split("@")[0] ?? email });
  return user;
}

export async function resolveSubject(input: {
  sub: string;
  email: string;
  name: string;
}): Promise<PortalUser> {
  let user = (await getUserBySub(input.sub)) ?? (await getUserByEmail(input.email));
  if (!user) {
    if (cfg.ACCESS_CONTROL_MODE === "enforce") {
      throw new HttpError(403, "Unrecognized subject");
    }
    user = {
      sub: input.sub,
      email: input.email,
      name: input.name,
      role: "user",
      projectIds: ["commerce"],
      active: true,
    };
    await putUser(user);
    await indexUserDirectory(user);
    await assignProject(user.sub, "commerce");
    await getStore().put(tables().userdata, {
      PK: `USERDATA#${user.sub}`,
      SK: "PROFILE",
      sub: user.sub,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: new Date().toISOString(),
    });
  }
  if (!user.active) throw new HttpError(403, "User is deactivated");
  const assignments = await listAssignments(user.sub);
  if (user.role === "superadmin") {
    return { ...user, projectIds: ["*"] };
  }
  return { ...user, projectIds: assignments.length ? assignments : user.projectIds };
}

export function canAccessProject(user: PortalUser, projectId: string): boolean {
  if (user.role === "superadmin") return true;
  if (user.projectIds.includes("*")) return true;
  return user.projectIds.includes(projectId);
}

export async function getProjectById(user: PortalUser, projectId: string): Promise<Project> {
  if (!canAccessProject(user, projectId)) {
    throw new HttpError(403, "Access denied for this project");
  }
  const project = await getProjectRecord(projectId);
  if (!project) throw new HttpError(404, "Not found");
  return project;
}

export function requireRole(user: PortalUser, roles: PortalUser["role"][]): void {
  if (!roles.includes(user.role) && user.role !== "superadmin") {
    throw new HttpError(403, "Forbidden");
  }
}

export async function upsertInvitedUser(input: {
  email: string;
  name: string;
  role: PortalUser["role"];
  projectIds: string[];
  actor: PortalUser;
}): Promise<PortalUser> {
  requireRole(input.actor, ["admin", "superadmin"]);
  const existing = await getUserByEmail(input.email);
  const user: PortalUser = existing
    ? { ...existing, name: input.name, role: input.role, active: true }
    : {
        sub: `invited-${input.email}`,
        email: input.email,
        name: input.name,
        role: input.role,
        projectIds: input.projectIds,
        active: true,
      };
  if (input.actor.role !== "superadmin" && user.role === "superadmin") {
    throw new HttpError(403, "Forbidden");
  }
  await putUser(user);
  await indexUserDirectory(user);
  for (const pid of input.projectIds) {
    if (input.actor.role !== "superadmin" && !canAccessProject(input.actor, pid)) {
      throw new HttpError(403, "Access denied for this project");
    }
    await assignProject(user.sub, pid);
  }
  await putActivity(input.actor.sub, "invite_user", input.email);
  return user;
}

/** Dummy export so scrypt remains available if we hash later. */
export function hashSecret(secret: string, salt: string): Buffer {
  return scryptSync(secret, salt, 32);
}

export function secretsEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
