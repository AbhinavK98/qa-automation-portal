import { readFile } from "node:fs/promises";
import { cfg } from "../config.js";
import { parseYaml } from "../util/yaml.js";
import {
  putEnvironment,
  putProject,
  putScenario,
  putTestCase,
  putWorkstream,
} from "./catalog.js";
import { assignProject, getUserByEmail, indexUserDirectory, putUser } from "./users.js";

interface SeedFile {
  projects?: Array<{
    id: string;
    name: string;
    repoOwner: string;
    repoName: string;
    workflowId: string;
    defaultBranch: string;
    installationId?: string | number;
    workstreams?: Array<{
      id: string;
      name: string;
      scenarios?: Array<{
        id: string;
        name: string;
        testCases?: Array<{ id: string; name: string; describe: string }>;
      }>;
    }>;
  }>;
  environments?: {
    global?: Array<{ id: string; name: string; baseUrl?: string }>;
    projects?: Record<string, Array<{ id: string; name: string; baseUrl?: string }>>;
  };
}

export async function seedCatalog(yamlPath: string): Promise<void> {
  const raw = await readFile(yamlPath, "utf8");
  const data = parseYaml(raw) as SeedFile;
  for (const p of data.projects ?? []) {
    await putProject({
      id: p.id,
      name: p.name,
      repoOwner: p.repoOwner,
      repoName: p.repoName,
      workflowId: p.workflowId,
      defaultBranch: p.defaultBranch,
      installationId: p.installationId ? String(p.installationId) : undefined,
    });
    for (const w of p.workstreams ?? []) {
      await putWorkstream({ id: w.id, projectId: p.id, name: w.name });
      for (const s of w.scenarios ?? []) {
        await putScenario({
          id: s.id,
          workstreamId: w.id,
          projectId: p.id,
          name: s.name,
        });
        for (const t of s.testCases ?? []) {
          await putTestCase({
            id: t.id,
            scenarioId: s.id,
            workstreamId: w.id,
            projectId: p.id,
            name: t.name,
            describe: t.describe,
          });
        }
      }
    }
  }
  for (const e of data.environments?.global ?? []) {
    await putEnvironment({ ...e, scope: "global" });
  }
  for (const [projectId, envs] of Object.entries(data.environments?.projects ?? {})) {
    for (const e of envs) {
      await putEnvironment({ ...e, scope: "project", projectId });
    }
  }
}

export async function bootstrapUsers(): Promise<void> {
  const existing = await getUserByEmail(cfg.BOOTSTRAP_SUPERADMIN_EMAIL);
  if (!existing) {
    const admin = {
      sub: "local-admin",
      email: cfg.BOOTSTRAP_SUPERADMIN_EMAIL,
      name: "Bootstrap Superadmin",
      role: "superadmin" as const,
      projectIds: ["*"] as ["*"],
      active: true,
    };
    await putUser(admin);
    await indexUserDirectory(admin);
  }
  for (const entry of cfg.LOCAL_DEV_USERS.split(",")) {
    const [email, _pw, role] = entry.split(":");
    if (!email) continue;
    const found = await getUserByEmail(email);
    if (found) continue;
    const user = {
      sub: `local-${email}`,
      email,
      name: email.split("@")[0] ?? email,
      role: (role as "user" | "admin" | "superadmin") || "user",
      projectIds: role === "superadmin" ? (["*"] as ["*"]) : ["commerce"],
      active: true,
    };
    await putUser(user);
    await indexUserDirectory(user);
    if (role !== "superadmin") {
      await assignProject(user.sub, "commerce");
    }
  }
}
