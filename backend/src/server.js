/**
 * Entry point — connects to MongoDB, boots the Express app, and wires
 * graceful shutdown so we don't drop in-flight requests or leak the DB pool.
 */
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { connectDB, registerGracefulShutdown } from "./config/db.js";
import { verifyEmailConnection } from "./services/emailService.js";
import { initializeStartupSocket } from "./socket/startupSocket.js";

async function start() {
  await connectDB();
  await verifyEmailConnection();

  const app = createApp();
  const server = app.listen(env.port, () => {
    initializeStartupSocket(server);
    console.log(`[server] SDW API listening on http://localhost:${env.port} (${env.nodeEnv})`);
    if (env.nodeEnv !== "production") {
      console.log(
        `[server] Marketing hub: GET /api/workspaces/:workspaceId/design/marketing/hub`
      );
      console.log(
        `[server] Designer hub: GET /api/workspaces/:workspaceId/design/designer/hub`
      );
    }
  });

  // --- Graceful shutdown (HTTP puis MongoDB via config/db.js) ---
  registerGracefulShutdown({
    beforeClose: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  });

  process.on("unhandledRejection", (reason) => {
    console.error("[server] unhandledRejection:", reason);
  });
  process.on("uncaughtException", (err) => {
    console.error("[server] uncaughtException:", err);
    process.exit(1);
  });
}

start().catch((err) => {
  console.error("[server] failed to start:", err);
  process.exit(1);
});
