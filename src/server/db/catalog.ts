import type {
  Environment,
  Project,
  Scenario,
  TestCase,
  Workstream,
} from "../../shared/types.js";
import { getStore, tables } from "./index.js";
import type { Item } from "./store.js";

function asProject(item: Item): Project {
  return {
    id: String(item.id),
    name: String(item.name),
    repoOwner: String(item.repoOwner),
    repoName: String(item.repoName),
    workflowId: String(item.workflowId),
    defaultBranch: String(item.defaultBranch),
    installationId: item.installationId ? String(item.installationId) : undefined,
  };
}

export async function putProject(p: Project): Promise<void> {
  await getStore().put(tables().catalog, {
    PK: "PROJECT",
    SK: `P#${p.id}`,
    entity: "project",
    ...p,
    GSI1PK: `ID#${p.id}`,
    GSI1SK: "PROJECT",
  });
}

export async function listProjects(): Promise<Project[]> {
  const items = await getStore().query(tables().catalog, { pk: "PROJECT" });
  return items.map(asProject);
}

export async function getProjectRecord(projectId: string): Promise<Project | undefined> {
  const item = await getStore().get(tables().catalog, "PROJECT", `P#${projectId}`);
  return item ? asProject(item) : undefined;
}

export async function resolveById(id: string): Promise<Item | undefined> {
  const items = await getStore().query(tables().catalog, {
    indexName: "GSI1",
    pk: `ID#${id}`,
  });
  return items[0];
}

export async function putWorkstream(w: Workstream): Promise<void> {
  await getStore().put(tables().catalog, {
    PK: `P#${w.projectId}`,
    SK: `WS#${w.id}`,
    entity: "workstream",
    ...w,
    GSI1PK: `ID#${w.id}`,
    GSI1SK: "WORKSTREAM",
  });
}

export async function listWorkstreams(projectId: string): Promise<Workstream[]> {
  const items = await getStore().query(tables().catalog, {
    pk: `P#${projectId}`,
    skBeginsWith: "WS#",
  });
  return items.map((i) => ({
    id: String(i.id),
    projectId: String(i.projectId),
    name: String(i.name),
  }));
}

export async function putScenario(s: Scenario): Promise<void> {
  await getStore().put(tables().catalog, {
    PK: `WS#${s.workstreamId}`,
    SK: `SC#${s.id}`,
    entity: "scenario",
    ...s,
    GSI1PK: `ID#${s.id}`,
    GSI1SK: "SCENARIO",
  });
}

export async function listScenarios(workstreamId: string): Promise<Scenario[]> {
  const items = await getStore().query(tables().catalog, {
    pk: `WS#${workstreamId}`,
    skBeginsWith: "SC#",
  });
  return items.map((i) => ({
    id: String(i.id),
    workstreamId: String(i.workstreamId),
    projectId: String(i.projectId),
    name: String(i.name),
  }));
}

export async function putTestCase(t: TestCase): Promise<void> {
  await getStore().put(tables().catalog, {
    PK: `SC#${t.scenarioId}`,
    SK: `TC#${t.id}`,
    entity: "testcase",
    ...t,
    GSI1PK: `ID#${t.id}`,
    GSI1SK: "TESTCASE",
  });
}

export async function listTestCases(scenarioId: string): Promise<TestCase[]> {
  const items = await getStore().query(tables().catalog, {
    pk: `SC#${scenarioId}`,
    skBeginsWith: "TC#",
  });
  return items.map((i) => ({
    id: String(i.id),
    scenarioId: String(i.scenarioId),
    workstreamId: String(i.workstreamId),
    projectId: String(i.projectId),
    name: String(i.name),
    describe: String(i.describe),
  }));
}

export async function putEnvironment(e: Environment): Promise<void> {
  const pk = e.scope === "global" ? "ENV#GLOBAL" : `P#${e.projectId}#ENV`;
  await getStore().put(tables().catalog, {
    PK: pk,
    SK: `E#${e.id}`,
    entity: "environment",
    ...e,
    GSI1PK: `ID#${e.id}`,
    GSI1SK: "ENV",
  });
}

export async function listEnvironments(projectId?: string): Promise<Environment[]> {
  const global = await getStore().query(tables().catalog, { pk: "ENV#GLOBAL" });
  const scoped = projectId
    ? await getStore().query(tables().catalog, { pk: `P#${projectId}#ENV` })
    : [];
  return [...global, ...scoped].map((i) => ({
    id: String(i.id),
    name: String(i.name),
    scope: i.scope === "project" ? "project" : "global",
    projectId: i.projectId ? String(i.projectId) : undefined,
    baseUrl: i.baseUrl ? String(i.baseUrl) : undefined,
  }));
}

export async function putDiscoveredSpec(
  projectId: string,
  spec: { id: string; path: string; describe: string; line: number },
): Promise<void> {
  await getStore().put(tables().catalog, {
    PK: `P#${projectId}#DISCOVERED`,
    SK: `DESC#${spec.id}`,
    entity: "discovered",
    projectId,
    ...spec,
    GSI1PK: `ID#${spec.id}`,
    GSI1SK: "DISCOVERED",
  });
}

export async function listDiscovered(projectId: string) {
  const items = await getStore().query(tables().catalog, {
    pk: `P#${projectId}#DISCOVERED`,
  });
  return items.map((i) => ({
    id: String(i.id),
    path: String(i.path),
    describe: String(i.describe),
    line: Number(i.line),
  }));
}

export async function loadFullCatalog() {
  const projects = await listProjects();
  const workstreams: Workstream[] = [];
  const scenarios: Scenario[] = [];
  const testCases: TestCase[] = [];
  const environments: Environment[] = await listEnvironments();
  for (const p of projects) {
    const ws = await listWorkstreams(p.id);
    workstreams.push(...ws);
    const extraEnv = await listEnvironments(p.id);
    for (const e of extraEnv) {
      if (e.scope === "project") environments.push(e);
    }
    for (const w of ws) {
      const sc = await listScenarios(w.id);
      scenarios.push(...sc);
      for (const s of sc) {
        testCases.push(...(await listTestCases(s.id)));
      }
    }
  }
  const uniqueEnv = environments.filter(
    (e, i, arr) => arr.findIndex((x) => x.id === e.id && x.scope === e.scope) === i,
  );
  return { projects, workstreams, scenarios, testCases, environments: uniqueEnv };
}
