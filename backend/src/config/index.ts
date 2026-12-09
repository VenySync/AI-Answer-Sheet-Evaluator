import dotenv from "dotenv";
dotenv.config();

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

function optional(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

export const config = {
  nodeEnv: optional("NODE_ENV", "development"),
  port: parseInt(optional("PORT", "4000"), 10),

  databaseUrl: required("DATABASE_URL"),

  jwt: {
    secret: required("JWT_SECRET"),
    expiresIn: optional("JWT_EXPIRES_IN", "7d"),
  },

  passwordReset: {
    expiresMinutes: parseInt(
      optional("PASSWORD_RESET_EXPIRES_MINUTES", "60"),
      10
    ),
  },

  cookie: {
    secure: optional("COOKIE_SECURE", "false") === "true",
    sameSite: optional("COOKIE_SAME_SITE", "lax") as "lax" | "strict" | "none",
  },

  cors: {
    origins: optional("CORS_ORIGINS", "http://localhost:3000").split(","),
  },

  redis: {
    url: optional("REDIS_URL", "redis://localhost:6379"),
  },

  email: {
    host: optional("SMTP_HOST", ""),
    port: parseInt(optional("SMTP_PORT", "587"), 10),
    user: optional("SMTP_USER", ""),
    pass: optional("SMTP_PASS", ""),
    from: optional("SMTP_FROM", "noreply@evaluator.local"),
  },

  frontendUrl: optional("FRONTEND_URL", "http://localhost:3000"),
  aiServiceUrl: optional("AI_SERVICE_URL", "http://localhost:8000"),
  internalApiSecret: optional("INTERNAL_API_SECRET", "change-this-internal-secret"),

  upload: {
    dir: optional("UPLOAD_DIR", "./uploads"),
    maxSizeMb: parseInt(optional("MAX_UPLOAD_SIZE_MB", "20"), 10),
  },
} as const;
