/**
 * Centralised, validated access to environment variables.
 * Anything that reads `process.env.*` directly is a code smell — import from here instead.
 */
import dotenv from "dotenv";

dotenv.config();

/** Read the first non-empty env var from a list of names (supports aliases). */
function requiredOne(names, fallback) {
  for (const name of names) {
    const value = process.env[name];
    if (value !== undefined && value !== "") return value;
  }
  const value = fallback;
  if (value === undefined || value === "") {
    throw new Error(`[env] Missing required environment variable: ${names.join(" or ")}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5000),

  // Accept MONGO_URI (tutorial / .env template) or MONGODB_URI (existing SDW config).
  mongoUri: requiredOne(["MONGO_URI", "MONGODB_URI"]),

  jwt: {
    secret: requiredOne(["JWT_SECRET"]),
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  },

  // Comma-separated allowed origins. In dev we also allow common Vite hosts.
  clientOrigins: (() => {
    const fromEnv = (process.env.CORS_ORIGIN || process.env.CLIENT_ORIGIN || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const devDefaults = [
      "http://localhost:8080",
      "http://127.0.0.1:8080",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
    ];
    if (process.env.NODE_ENV === "production") return fromEnv.length ? fromEnv : devDefaults;
    return [...new Set([...fromEnv, ...devDefaults])];
  })(),

  cookie: {
    secure: process.env.COOKIE_SECURE === "true",
    // sameSite=lax works for same-site dev. Use "none" + secure=true for cross-site in prod.
    sameSite: process.env.COOKIE_SECURE === "true" ? "none" : "lax",
  },

  /** Public app URL for links in emails (invite accept page). */
  appPublicUrl: (
    process.env.APP_PUBLIC_URL ||
    process.env.CLIENT_ORIGIN?.split(",")[0]?.trim() ||
    "http://localhost:8080"
  ).replace(/\/$/, ""),

  /**
   * Gmail SMTP (optional). When GMAIL_USER + GMAIL_APP_PASSWORD are set,
   * invitation emails are sent automatically.
   */
  email: {
    get enabled() {
      return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
    },
    from:
      process.env.EMAIL_FROM ||
      (process.env.GMAIL_USER ? `SDW <${process.env.GMAIL_USER}>` : "SDW <noreply@localhost>"),
    smtp: {
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      user: process.env.GMAIL_USER || "",
      pass: process.env.GMAIL_APP_PASSWORD || "",
    },
  },
};

export const isProduction = env.nodeEnv === "production";
