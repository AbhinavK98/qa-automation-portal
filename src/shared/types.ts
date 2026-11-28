export type Role = "user" | "admin" | "superadmin";

export interface Project {
  id: string;
  name: string;
  repoOwner: string;
  repoName: string;
  workflowId: string;
  defaultBranch: string;
  installationId?: string;
}

export interface Workstream {
  id: string;
  projectId: string;
  name: string;
}

export interface Scenario {
  id: string;
  workstreamId: string;
  projectId: string;
  name: string;
}

export interface TestCase {
  id: string;
  scenarioId: string;
  workstreamId: string;
  projectId: string;
  name: string;
  describe: string;
}

export interface Environment {
  id: string;
  name: string;
  scope: "global" | "project";
  projectId?: string;
  baseUrl?: string;
}

export interface PortalUser {
  sub: string;
  email: string;
  name: string;
  role: Role;
  projectIds: string[];
  active: boolean;
}

export type RunStatus =
  | "queued"
  | "in_progress"
  | "completed"
  | "failure"
  | "cancelled"
  | "unknown";

export interface Schedule {
  id: string;
  projectId: string;
  cron: string;
  timezone: string;
  testCaseIds: string[];
  environmentId: string;
  label: string;
  enabled: boolean;
  nextFireAt?: string;
  createdBy: string;
}

export interface FeedbackItem {
  id: string;
  userSub: string;
  rating: number;
  note: string;
  screenshotKey?: string;
  createdAt: string;
}
