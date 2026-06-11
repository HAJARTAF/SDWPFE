/**
 * Express app factory.
 *
 * Kept separate from server.js so the same app can be:
 *   - booted in `server.js` for normal runs
 *   - imported in tests without binding a port
 *   - mounted under serverless adapters later if needed
 */
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import path from "path";
import { fileURLToPath } from "url";

import { env, isProduction } from "./config/env.js";
import { notFoundHandler, errorHandler } from "./middleware/errorMiddleware.js";

import authRoutes from "./routes/authRoutes.js";
import tenantRoutes from "./routes/tenantRoutes.js";
import workspaceRoutes from "./routes/workspaceRoutes.js";
import invitationRoutes from "./routes/invitationRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import usersRoutes from "./routes/users.js";
import messageRoutes from "./routes/messageRoutes.js";
import hrPublicRoutes from "./routes/hrPublicRoutes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  // --- Trust proxy in production (needed for secure cookies behind a load balancer) ---
  if (isProduction) app.set("trust proxy", 1);

  // --- Core middleware ---
  // Class document uploads send base64 in JSON — allow larger payloads than default 1mb.
  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  // --- CORS ---
  // We send cookies, so we MUST whitelist origins explicitly (cannot use `*` with credentials).
  app.use(
    cors({
      origin(origin, cb) {
        // Allow requests with no origin (curl, server-to-server, healthchecks)
        if (!origin) return cb(null, true);
        if (env.clientOrigins.includes(origin)) return cb(null, true);
        return cb(new Error(`CORS: origin not allowed: ${origin}`));
      },
      credentials: true,
    })
  );

  // --- Request logging ---
  if (!isProduction) app.use(morgan("dev"));

  // --- Static uploads (workspace files) ---
  app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

  // --- Health check ---
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, env: env.nodeEnv, ts: new Date().toISOString() });
  });

  // --- Legacy User CRUD (tutoriel — lecture seule, auth + tenant requis) ---
  app.use("/users", usersRoutes);

  // --- Domain routes (authenticated SDW API) ---
  app.use("/api/auth", authRoutes);
  app.use("/api/tenant", tenantRoutes);
  app.use("/api/workspaces", workspaceRoutes);
  app.use("/api/invitations", invitationRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/conversations", messageRoutes);
  app.use("/api/careers", hrPublicRoutes);

  // --- 404 + error handlers (must be last) ---
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
