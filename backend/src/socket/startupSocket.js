import { Server } from "socket.io";
import { verifyAuthToken } from "../services/tokenService.js";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { StartupPresence } from "../models/StartupPresence.js";
import { Tenant } from "../models/Tenant.js";
import { setWorkspaceIo } from "../services/roadmapBroadcast.js";

const PRESENCE_TTL_MS = 90_000;

async function upsertPresence({ tenantId, workspaceId, userId, status, socketId }) {
  return StartupPresence.findOneAndUpdate(
    { workspaceId, userId },
    {
      $set: {
        tenantId,
        workspaceId,
        userId,
        status,
        lastSeenAt: new Date(),
        socketId: socketId ?? "",
      },
    },
    { upsert: true, new: true }
  ).lean();
}

async function broadcastPresence(io, workspaceId) {
  const list = await StartupPresence.find({ workspaceId }).lean();
  const now = Date.now();
  const enriched = list.map((p) => ({
    ...p,
    id: p._id,
    isActive: p.status === "online" && now - new Date(p.lastSeenAt).getTime() < PRESENCE_TTL_MS,
  }));
  io.to(`workspace:${workspaceId}`).emit("presence:update", { presence: enriched });
}

export function initializeStartupSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    path: "/socket.io",
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace("Bearer ", "");
      if (!token) return next(new Error("Authentication required"));
      const payload = verifyAuthToken(token);
      const user = await User.findById(payload.sub);
      if (!user) return next(new Error("User not found"));
      socket.data.user = user;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  setWorkspaceIo(io);

  io.on("connection", (socket) => {
    let workspaceId = null;
    let tenantId = null;

    /** Join workspace room for roadmap sync (all sectors). */
    socket.on("workspace:subscribe", async ({ workspaceId: wsId }, cb) => {
      try {
        if (!wsId) throw new Error("workspaceId required");
        const access = await UserWorkspaceAccess.findOne({
          userId: socket.data.user._id,
          workspaceId: wsId,
          tenantId: socket.data.user.tenantId,
        });
        if (!access) throw new Error("Not a workspace member");
        workspaceId = String(wsId);
        tenantId = String(socket.data.user.tenantId);
        socket.join(`workspace:${workspaceId}`);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("presence:subscribe", async ({ workspaceId: wsId }, cb) => {
      try {
        if (!wsId) throw new Error("workspaceId required");
        const tenant = await Tenant.findById(socket.data.user.tenantId);
        if (tenant?.sector !== "startup") throw new Error("Not a startup tenant");

        const access = await UserWorkspaceAccess.findOne({
          userId: socket.data.user._id,
          workspaceId: wsId,
        });
        if (!access) throw new Error("Not a workspace member");

        workspaceId = String(wsId);
        tenantId = String(socket.data.user.tenantId);
        socket.join(`workspace:${workspaceId}`);

        await upsertPresence({
          tenantId,
          workspaceId,
          userId: socket.data.user._id,
          status: "online",
          socketId: socket.id,
        });
        await broadcastPresence(io, workspaceId);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("presence:heartbeat", async ({ workspaceId: wsId }) => {
      const wid = wsId || workspaceId;
      if (!wid || !tenantId) return;
      await upsertPresence({
        tenantId,
        workspaceId: wid,
        userId: socket.data.user._id,
        status: "online",
        socketId: socket.id,
      });
    });

    socket.on("disconnect", async () => {
      if (!workspaceId || !tenantId) return;
      await upsertPresence({
        tenantId,
        workspaceId,
        userId: socket.data.user._id,
        status: "offline",
        socketId: "",
      });
      await broadcastPresence(io, workspaceId);
    });
  });

  return io;
}
