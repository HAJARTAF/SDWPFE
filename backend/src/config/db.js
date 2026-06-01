/**
 * Configuration MongoDB via Mongoose — connexion robuste, événements de cycle
 * de vie, reconnexions limitées et arrêt gracieux (SIGINT / SIGTERM).
 */
import mongoose from "mongoose";
import { env, isProduction } from "./env.js";

mongoose.set("strictQuery", true);
// Index automatiques en développement uniquement (performances en production).
mongoose.set("autoIndex", !isProduction);

const MAX_CONNECT_RETRIES = 5;
const RETRY_DELAY_MS = 2_000;
const MAX_RECONNECT_ATTEMPTS = 5;

/** Options de pool et timeouts pour la production. */
const connectionOptions = {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5_000,
  socketTimeoutMS: 45_000,
};

let reconnectAttempts = 0;
let lifecycleListenersRegistered = false;
let gracefulShutdownRegistered = false;

/**
 * Enregistre les écouteurs Mongoose (connected, error, disconnected).
 * Idempotent — n'enregistre qu'une seule fois par processus.
 */
function registerLifecycleListeners() {
  if (lifecycleListenersRegistered) return;
  lifecycleListenersRegistered = true;

  mongoose.connection.on("connected", () => {
    reconnectAttempts = 0;
    console.log("[db] ✓ MongoDB connecté (événement connected)");
  });

  mongoose.connection.on("error", (err) => {
    console.error("[db] ✗ Erreur de connexion MongoDB:", err.message);
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("[db] ⚠ MongoDB déconnecté (événement disconnected)");
    scheduleReconnect();
  });
}

/**
 * Tente une reconnexion limitée après une déconnexion involontaire.
 */
function scheduleReconnect() {
  if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    console.error(
      `[db] ✗ Abandon après ${MAX_RECONNECT_ATTEMPTS} tentatives de reconnexion`
    );
    return;
  }

  if (mongoose.connection.readyState !== 0) return;

  reconnectAttempts += 1;
  const delay = RETRY_DELAY_MS * reconnectAttempts;

  console.log(
    `[db] Reconnexion ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} dans ${delay}ms…`
  );

  setTimeout(async () => {
    try {
      await mongoose.connect(env.mongoUri, connectionOptions);
    } catch (err) {
      console.error(
        `[db] ✗ Reconnexion ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} échouée:`,
        err.message
      );
      scheduleReconnect();
    }
  }, delay).unref();
}

/**
 * Connexion initiale avec tentatives successives limitées.
 */
async function connectWithRetry(attempt = 1) {
  try {
    return await mongoose.connect(env.mongoUri, connectionOptions);
  } catch (err) {
    if (attempt >= MAX_CONNECT_RETRIES) throw err;

    console.error(
      `[db] ✗ Connexion échouée (tentative ${attempt}/${MAX_CONNECT_RETRIES}):`,
      err.message
    );
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return connectWithRetry(attempt + 1);
  }
}

/**
 * Intercepte SIGINT / SIGTERM pour fermer proprement le pool Mongoose
 * avant d'arrêter le processus Node.js.
 *
 * @param {{ beforeClose?: () => Promise<void> }} [hooks] — ex. fermeture du serveur HTTP
 */
export function registerGracefulShutdown(hooks = {}) {
  if (gracefulShutdownRegistered) return;
  gracefulShutdownRegistered = true;

  const shutdown = async (signal) => {
    console.log(`\n[db] ${signal} reçu — fermeture gracieuse MongoDB…`);

    try {
      if (hooks.beforeClose) await hooks.beforeClose();
      await mongoose.connection.close();
      console.log("[db] ✓ Connexion Mongoose fermée proprement");
      process.exit(0);
    } catch (err) {
      console.error("[db] ✗ Erreur lors de la fermeture gracieuse:", err.message);
      process.exit(1);
    }
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

/**
 * Connecte à MongoDB via MONGO_URI (ou MONGODB_URI).
 * @returns {Promise<typeof mongoose>}
 */
export async function connectDB() {
  registerLifecycleListeners();

  console.log("[db] Connexion à MongoDB…");

  const conn = await connectWithRetry();
  const { host, name } = conn.connection;

  console.log("[db] ✓ MongoDB connecté avec succès");
  console.log(`[db]   Host:     ${host}`);
  console.log(`[db]   Database: ${name}`);
  console.log(
    `[db]   Pool:     maxPoolSize=${connectionOptions.maxPoolSize}, autoIndex=${!isProduction}`
  );

  return conn;
}

/** Fermeture explicite du pool — utilisée par les tests et l'arrêt gracieux. */
export async function disconnectDB() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.connection.close();
  console.log("[db] Connexion MongoDB fermée");
}
