import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import type { WorkspaceRoadmap } from "@/lib/api";

const API_URL = (
  import.meta.env.VITE_API_URL?.trim() || (import.meta.env.DEV ? "http://localhost:5000" : "")
).replace(/\/$/, "");

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("sdw_token");
}

export type RoadmapSocketHandlers = {
  onCreated?: (roadmap: WorkspaceRoadmap) => void;
  onUpdated?: (roadmap: WorkspaceRoadmap) => void;
  onPhaseUpdated?: (roadmap: WorkspaceRoadmap) => void;
  onItemUpdated?: (roadmap: WorkspaceRoadmap) => void;
  onCommentAdded?: (roadmap: WorkspaceRoadmap) => void;
  onDeleted?: (roadmapId: string) => void;
};

export function useRoadmapSocket(workspaceId: string | undefined, handlers: RoadmapSocketHandlers) {
  useEffect(() => {
    if (!workspaceId) return undefined;
    const token = getToken();
    if (!token) return undefined;

    const socket: Socket = io(API_URL || window.location.origin, {
      path: "/socket.io",
      auth: { token },
      transports: ["websocket", "polling"],
    });

    const apply = (payload: { roadmap?: WorkspaceRoadmap & { deleted?: boolean } }) => {
      if (!payload?.roadmap) return;
      if (payload.roadmap.deleted && payload.roadmap.id) {
        handlers.onDeleted?.(payload.roadmap.id);
        return;
      }
      return payload.roadmap;
    };

    socket.on("connect", () => {
      socket.emit("workspace:subscribe", { workspaceId }, () => {});
    });

    socket.on("roadmap:created", (payload: { roadmap: WorkspaceRoadmap }) => {
      const r = apply(payload);
      if (r) handlers.onCreated?.(r);
    });
    socket.on(
      "roadmap:updated",
      (payload: { roadmap: WorkspaceRoadmap & { deleted?: boolean } }) => {
        if (payload.roadmap?.deleted && payload.roadmap.id) {
          handlers.onDeleted?.(payload.roadmap.id);
          return;
        }
        const r = apply(payload);
        if (r) handlers.onUpdated?.(r);
      },
    );
    socket.on("roadmap:phase:updated", (payload: { roadmap: WorkspaceRoadmap }) => {
      const r = apply(payload);
      if (r) handlers.onPhaseUpdated?.(r);
    });
    socket.on("roadmap:item:updated", (payload: { roadmap: WorkspaceRoadmap }) => {
      const r = apply(payload);
      if (r) handlers.onItemUpdated?.(r);
    });
    socket.on("roadmap:comment:added", (payload: { roadmap: WorkspaceRoadmap }) => {
      const r = apply(payload);
      if (r) handlers.onCommentAdded?.(r);
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers refreshed via stable workspaceId subscription
  }, [workspaceId]);
}
