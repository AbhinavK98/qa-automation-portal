import { z } from "zod";

export const errorSchema = z.object({ error: z.string() });

export const healthSchema = z.object({
  ok: z.literal(true),
  service: z.string(),
  time: z.string(),
});

export const authConfigSchema = z.object({
  mode: z.enum(["local", "firebase", "oidc"]),
  issuer: z.string().optional(),
  clientId: z.string().optional(),
  authorizationUrl: z.string().optional(),
  redirectUri: z.string().optional(),
  firebaseApiKey: z.string().optional(),
  firebaseAuthDomain: z.string().optional(),
});

export const firebaseAuthSchema = z.union([
  z.object({ idToken: z.string().min(10) }),
  z.object({
    email: z.string().email(),
    password: z.string().min(6),
    mode: z.enum(["signin", "signup"]).default("signin"),
  }),
]);

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const tokenExchangeSchema = z.object({
  code: z.string().min(1),
  codeVerifier: z.string().min(1),
  redirectUri: z.string().url(),
});

export const meSchema = z.object({
  sub: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.enum(["user", "admin", "superadmin"]),
  projectIds: z.array(z.string()),
  active: z.boolean(),
});

export const sessionSchema = z.object({
  token: z.string(),
  user: meSchema,
});

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  repoOwner: z.string(),
  repoName: z.string(),
  workflowId: z.string(),
  defaultBranch: z.string(),
  installationId: z.string().optional(),
});

export const workstreamSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  name: z.string(),
});

export const scenarioSchema = z.object({
  id: z.string(),
  workstreamId: z.string(),
  projectId: z.string(),
  name: z.string(),
});

export const testCaseSchema = z.object({
  id: z.string(),
  scenarioId: z.string(),
  workstreamId: z.string(),
  projectId: z.string(),
  name: z.string(),
  describe: z.string(),
});

export const environmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  scope: z.enum(["global", "project"]),
  projectId: z.string().optional(),
  baseUrl: z.string().optional(),
});

export const catalogSchema = z.object({
  projects: z.array(projectSchema),
  workstreams: z.array(workstreamSchema),
  scenarios: z.array(scenarioSchema),
  testCases: z.array(testCaseSchema),
  environments: z.array(environmentSchema),
});

export const catalogOverviewSchema = z.object({
  projects: z.array(
    z.object({
      project: projectSchema,
      workstreamCount: z.number(),
      scenarioCount: z.number(),
      testCaseCount: z.number(),
    }),
  ),
});

export const triggerPreflightSchema = z.object({
  projectId: z.string(),
  testCaseIds: z.array(z.string()).min(1),
  environmentId: z.string(),
  branch: z.string().optional(),
});

export const triggerSchema = triggerPreflightSchema.extend({
  label: z.string().optional(),
});

export const preflightResultSchema = z.object({
  ok: z.boolean(),
  project: projectSchema,
  testCases: z.array(testCaseSchema),
  environment: environmentSchema,
  warnings: z.array(z.string()),
});

export const triggerResultSchema = z.object({
  dispatchId: z.string(),
  projectId: z.string(),
  message: z.string(),
});

export const runRowSchema = z.object({
  id: z.number(),
  projectId: z.string(),
  status: z.string(),
  conclusion: z.string().nullable(),
  displayTitle: z.string(),
  runNumber: z.number(),
  htmlUrl: z.string(),
  actor: z.string(),
  portalTriggered: z.boolean(),
  triggeredBy: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  durationMs: z.number().nullable(),
  cancelable: z.boolean(),
});

export const runsListSchema = z.object({
  runs: z.array(runRowSchema),
  page: z.number(),
  perPage: z.number(),
});

export const jobStepSchema = z.object({
  name: z.string(),
  status: z.string(),
  conclusion: z.string().nullable(),
  number: z.number(),
});

export const jobSchema = z.object({
  id: z.number(),
  name: z.string(),
  status: z.string(),
  conclusion: z.string().nullable(),
  steps: z.array(jobStepSchema),
});

export const artifactSchema = z.object({
  id: z.number(),
  name: z.string(),
  sizeInBytes: z.number(),
  expired: z.boolean(),
  expiresAt: z.string().nullable(),
});

export const runDetailsSchema = z.object({
  run: runRowSchema,
  jobs: z.array(jobSchema),
  logs: z.string(),
  artifacts: z.array(artifactSchema),
});

export const summarySchema = z.object({
  passRate: z.number(),
  runVolume: z.number(),
  meanDurationMs: z.number(),
  failureCount: z.number(),
  trend: z.array(
    z.object({
      day: z.string(),
      runs: z.number(),
      passed: z.number(),
      failed: z.number(),
    }),
  ),
});

export const ticketSchema = z.object({
  ticket: z.string(),
  url: z.string(),
  expiresInSeconds: z.number(),
});

export const scheduleSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  cron: z.string(),
  timezone: z.string(),
  testCaseIds: z.array(z.string()),
  environmentId: z.string(),
  label: z.string(),
  enabled: z.boolean(),
  nextFireAt: z.string().optional(),
  createdBy: z.string(),
});

export const schedulesListSchema = z.object({
  schedules: z.array(scheduleSchema),
});

export const createScheduleSchema = z.object({
  projectId: z.string(),
  cron: z.string().min(9),
  timezone: z.string().default("UTC"),
  testCaseIds: z.array(z.string()).min(1),
  environmentId: z.string(),
  label: z.string().min(1),
  enabled: z.boolean().default(true),
});

export const patchScheduleSchema = createScheduleSchema.partial();

export const feedbackStatusEnum = z.enum(["NEW", "REVIEWED", "RESOLVED"]);
export const feedbackPriorityEnum = z.enum(["Low", "Medium", "High", "Critical"]);

export const feedbackSchema = z.object({
  id: z.string(),
  userSub: z.string(),
  userName: z.string().optional(),
  userEmail: z.string().optional(),
  category: z.string().default("General"),
  priority: feedbackPriorityEnum.default("Medium"),
  pageRoute: z.string().optional(),
  userAgent: z.string().optional(),
  wantsEmailFollowup: z.boolean().default(false),
  status: feedbackStatusEnum.default("NEW"),
  adminNote: z.string().optional(),
  resolvedAt: z.string().optional(),
  rating: z.number().default(5),
  note: z.string(),
  screenshotKey: z.string().optional(),
  screenshotUrl: z.string().optional(),
  createdAt: z.string(),
});

export const createFeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5).optional().default(5),
  note: z.string().min(1).max(4000),
  category: z.string().optional().default("General"),
  priority: feedbackPriorityEnum.optional().default("Medium"),
  pageRoute: z.string().optional(),
  userAgent: z.string().optional(),
  wantsEmailFollowup: z.boolean().optional().default(false),
  screenshotKey: z.string().optional(),
});

export const patchFeedbackStatusSchema = z.object({
  status: feedbackStatusEnum,
  adminNote: z.string().max(2000).optional(),
});

export const feedbackListSchema = z.object({
  items: z.array(feedbackSchema),
});

export const feedbackRatingSchema = z.object({
  average: z.number(),
  count: z.number(),
  myRating: z.number().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
});

export const createAppReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
});

export const feedbackConfigSchema = z.object({
  enabled: z.boolean(),
  maxStars: z.literal(5),
});

export const adminUserSchema = z.object({
  sub: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.enum(["user", "admin", "superadmin"]),
  projectIds: z.array(z.string()),
  active: z.boolean(),
});

export const adminUsersSchema = z.object({ users: z.array(adminUserSchema) });

export const inviteUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  role: z.enum(["user", "admin", "superadmin"]).default("user"),
  projectIds: z.array(z.string()).default([]),
});

export const patchUserSchema = z.object({
  sub: z.string(),
  role: z.enum(["user", "admin", "superadmin"]).optional(),
  projectIds: z.array(z.string()).optional(),
  active: z.boolean().optional(),
  name: z.string().optional(),
});

export const activitySchema = z.object({
  sub: z.string(),
  timestamp: z.string(),
  action: z.string(),
  detail: z.string(),
});

export const activityListSchema = z.object({ events: z.array(activitySchema) });

export const accessRequestSchema = z.object({
  requestType: z.enum(["PROJECT", "ADMIN"]).optional().default("PROJECT"),
  targetProject: z.string().optional(),
  forSelf: z.boolean().optional().default(true),
  email: z.string().email(),
  name: z.string().min(1),
  beneficiaryName: z.string().optional(),
  beneficiaryEmail: z.string().email().optional().or(z.literal("")),
  reason: z.string().max(500).optional().default(""),
});

export const accessRequestItemSchema = accessRequestSchema.extend({
  requestId: z.string(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]),
  createdAt: z.string(),
});

export const accessRequestsListSchema = z.object({
  requests: z.array(accessRequestItemSchema),
});

export const reportsListSchema = z.object({
  reports: z.array(
    z.object({
      projectId: z.string(),
      runId: z.number(),
      artifactId: z.number(),
      name: z.string(),
      sizeInBytes: z.number(),
      expiresAt: z.string().nullable(),
      status: z.string(),
    }),
  ),
  page: z.number(),
  perPage: z.number(),
});

export const discoveredSpecSchema = z.object({
  id: z.string(),
  path: z.string(),
  describe: z.string(),
  line: z.number(),
});

export const discoverResultSchema = z.object({
  specs: z.array(discoveredSpecSchema),
});

export const workflowsSchema = z.object({
  workflows: z.array(
    z.object({
      projectId: z.string(),
      id: z.string(),
      name: z.string(),
      path: z.string(),
      state: z.string(),
    }),
  ),
});
