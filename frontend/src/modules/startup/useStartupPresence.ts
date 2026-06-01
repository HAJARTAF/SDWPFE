import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { StartupPresenceEntry } from "@/lib/api";

const API_URL = (
  import.meta.env.VITE_API_URL?.trim() || (import.meta.env.DEV ? "http://localhost:5000" : "")
).replace(/\/$/, "");

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("sdw_token");
}

export function useStartupPresence(workspaceId: string | undefined) {
  const [presence, setPresence] = useState<StartupPresenceEntry[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!workspaceId) return undefined;
    const token = getToken();
    if (!token) return undefined;

    const socket: Socket = io(API_URL || window.location.origin, {
      path: "/socket.io",
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("presence:subscribe", { workspaceId }, () => {});
    });

    socket.on("presence:update", (payload: { presence: StartupPresenceEntry[] }) => {
      setPresence(payload.presence ?? []);
    });

    socket.on("disconnect", () => setConnected(false));

    const heartbeat = window.setInterval(() => {
      if (socket.connected) {
        socket.emit("presence:heartbeat", { workspaceId });
      }
    }, 25_000);

    return () => {
      window.clearInterval(heartbeat);
      socket.disconnect();
    };
  }, [workspaceId]);

  return { presence, connected };
}
