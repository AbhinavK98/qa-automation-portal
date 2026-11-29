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
import { createFeedback, listFeedback } from "./feedback.js";
import { getStore, tables } from "./index.js";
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
  const primaryAdmins = [
    { sub: "owner-abhinav", email: "abhinavshaindilya94@gmail.com", name: "Abhinav Kumar" },
    { sub: "local-admin", email: cfg.BOOTSTRAP_SUPERADMIN_EMAIL, name: "Bootstrap Superadmin" },
  ];
  for (const a of primaryAdmins) {
    const existing = await getUserByEmail(a.email);
    if (!existing) {
      const admin = {
        sub: a.sub,
        email: a.email,
        name: a.name,
        role: "superadmin" as const,
        projectIds: ["*"] as ["*"],
        active: true,
      };
      await putUser(admin);
      await indexUserDirectory(admin);
      await getStore().put(tables().userdata, {
        PK: `USERDATA#${admin.sub}`,
        SK: "PROFILE",
        sub: admin.sub,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        theme: "enterprise-light",
        createdAt: new Date().toISOString(),
      });
    }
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

  // Ensure run_configs and feedback collections are initialized in Firestore
  const existingConfig = await getStore().get(tables().runConfigs, "RUN_CONFIG#commerce", "DEFAULT");
  if (!existingConfig) {
    await getStore().put(tables().runConfigs, {
      PK: "RUN_CONFIG#commerce",
      SK: "DEFAULT",
      id: "default-smoke",
      projectId: "commerce",
      category: "smoke",
      environmentId: "staging",
      testCaseIds: ["create-order", "keyword-search"],
      createdBy: "owner-abhinav",
      createdAt: new Date().toISOString(),
      GSI1PK: "RUN_CONFIGS",
      GSI1SK: "commerce",
    });
  }
  const existingFb = await listFeedback();
  if (existingFb.length === 0) {
    await createFeedback({
      userSub: "owner-abhinav",
      userName: "Abhinav Kumar",
      userEmail: "abhinavshaindilya94@gmail.com",
      category: "General",
      priority: "Low",
      pageRoute: "Summary",
      rating: 5,
      note: "Portal initialized with Firebase Auth and Cloud Firestore.",
    });
  }
}
