import { z } from "zod";

const booleanString = z
  .enum(["true", "false", "1", "0"])
  .transform((val) => val === "true" || val === "1");

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    APP_ORIGIN: z.string().url().default("http://localhost:5173"),

    DATABASE_URL: z.string().optional(),

    SESSION_SECRET: z.string().optional(),
    COOKIE_SECURE: booleanString.optional(),

    OAUTH_GITHUB_CLIENT_ID: z.string().optional(),
    OAUTH_GITHUB_CLIENT_SECRET: z.string().optional(),
    OAUTH_GOOGLE_CLIENT_ID: z.string().optional(),
    OAUTH_GOOGLE_CLIENT_SECRET: z.string().optional(),

    ALLOW_TEACHER_SIGNUP: booleanString.default("false"),

    TUTOR_ENABLED: booleanString.default("false"),
    LLM_PROVIDER: z.string().default("mock"),
    LLM_API_KEY: z.string().optional(),
    LLM_MODEL: z.string().optional(),
    LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(2500),
    LLM_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),

    STUDY_MODE: booleanString.default("false"),
    STUDY_SALT: z.string().optional(),
    STUDY_DELAYED_DAYS: z.coerce.number().int().positive().default(7),

    RETENTION_DAYS: z.coerce.number().int().positive().default(365),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),

    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    ERROR_TRACKING_DSN: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production") {
      if (!env.DATABASE_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DATABASE_URL"],
          message: "DATABASE_URL is required in production",
        });
      }
      if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SESSION_SECRET"],
          message: "SESSION_SECRET (>= 32 chars) is required in production",
        });
      }
    }
  });

export type RawEnv = z.input<typeof envSchema>;

export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  appOrigin: string;
  databaseUrl: string | undefined;
  sessionSecret: string;
  cookieSecure: boolean;
  oauthGithubClientId: string | undefined;
  oauthGithubClientSecret: string | undefined;
  oauthGoogleClientId: string | undefined;
  oauthGoogleClientSecret: string | undefined;
  allowTeacherSignup: boolean;
  tutorEnabled: boolean;
  llmProvider: string;
  llmApiKey: string | undefined;
  llmModel: string | undefined;
  llmTimeoutMs: number;
  llmMaxRetries: number;
  studyMode: boolean;
  studySalt: string;
  studyDelayedDays: number;
  retentionDays: number;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  logLevel: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
  errorTrackingDsn: string | undefined;
}

export function loadConfig(source: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = envSchema.parse(source);
  const devSecret = "dev-only-session-secret-do-not-use-in-prod-32bytes";
  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    appOrigin: parsed.APP_ORIGIN,
    databaseUrl: parsed.DATABASE_URL,
    sessionSecret: parsed.SESSION_SECRET ?? devSecret,
    cookieSecure: parsed.COOKIE_SECURE ?? parsed.NODE_ENV === "production",
    oauthGithubClientId: parsed.OAUTH_GITHUB_CLIENT_ID,
    oauthGithubClientSecret: parsed.OAUTH_GITHUB_CLIENT_SECRET,
    oauthGoogleClientId: parsed.OAUTH_GOOGLE_CLIENT_ID,
    oauthGoogleClientSecret: parsed.OAUTH_GOOGLE_CLIENT_SECRET,
    allowTeacherSignup: parsed.ALLOW_TEACHER_SIGNUP,
    tutorEnabled: parsed.TUTOR_ENABLED,
    llmProvider: parsed.LLM_PROVIDER,
    llmApiKey: parsed.LLM_API_KEY,
    llmModel: parsed.LLM_MODEL,
    llmTimeoutMs: parsed.LLM_TIMEOUT_MS,
    llmMaxRetries: parsed.LLM_MAX_RETRIES,
    studyMode: parsed.STUDY_MODE,
    studySalt: parsed.STUDY_SALT ?? "dev-only-study-salt",
    studyDelayedDays: parsed.STUDY_DELAYED_DAYS,
    retentionDays: parsed.RETENTION_DAYS,
    rateLimitMax: parsed.RATE_LIMIT_MAX,
    rateLimitWindowMs: parsed.RATE_LIMIT_WINDOW_MS,
    logLevel: parsed.LOG_LEVEL,
    errorTrackingDsn: parsed.ERROR_TRACKING_DSN,
  };
}
