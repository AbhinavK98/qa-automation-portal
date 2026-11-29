import { config as loadEnv } from "dotenv";
import { z } from "zod";

loadEnv();

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(3000),
  PUBLIC_BASE_URL: z.string().default("http://localhost:5173"),
  AUTH_MODE: z.enum(["local", "firebase", "oidc"]).default("local"),
  ACCESS_CONTROL_MODE: z.enum(["open", "enforce"]).default("open"),
  BOOTSTRAP_SUPERADMIN_EMAIL: z.string().email().default("admin@local.dev"),
  SESSION_SECRET: z.string().min(8).default("dev-session-secret-change-me"),
  LOCAL_DEV_USERS: z.string().default("admin@local.dev:admin:superadmin,qa@local.dev:qa:user"),
  OIDC_ISSUER: z.string().optional().default(""),
  OIDC_CLIENT_ID: z.string().optional().default(""),
  OIDC_CLIENT_SECRET: z.string().optional().default(""),
  OIDC_REDIRECT_URI: z.string().optional().default(""),
  FIREBASE_PROJECT_ID: z.string().optional().default(""),
  FIREBASE_API_KEY: z.string().optional().default(""),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(""),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(""),
  FIREBASE_SERVICE_ACCOUNT_PATH: z.string().optional().default(""),
  FIREBASE_STORAGE_BUCKET: z.string().optional().default(""),
  CATALOG_TABLE: z.string().default("catalog"),
  USERS_TABLE: z.string().default("users_operational"),
  ACCESS_REQUESTS_TABLE: z.string().default("access_requests"),
  FEEDBACK_TABLE: z.string().default("feedback"),
  RUN_CONFIGS_TABLE: z.string().default("run_configs"),
  USERDATA_TABLE: z.string().default("userdata"),
  S3_BUCKET: z.string().default("qa-portal"),
  GITHUB_APP_ID: z.string().optional().default(""),
  GITHUB_APP_PRIVATE_KEY: z.string().optional().default(""),
  GITHUB_APP_PRIVATE_KEY_PATH: z.string().optional().default(""),
  GITHUB_WEBHOOK_SECRET: z.string().default("change-me-webhook-secret"),
  SMTP_HOST: z.string().default("127.0.0.1"),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().default("qa-portal@localhost"),
  SMTP_SECURE: z.string().default("false"),
  ACCESS_REQUEST_NOTIFY_EMAIL: z.string().optional().default(""),
  USE_MEMORY_DB: z.string().default("true"),
  MOCK_GITHUB: z.string().default("true"),
});

export const cfg = schema.parse(process.env);

export const isProd = cfg.NODE_ENV === "production";
export const useMemoryDb = cfg.USE_MEMORY_DB === "true";
export const mockGithub = cfg.MOCK_GITHUB === "true";
