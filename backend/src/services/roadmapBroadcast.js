/** Workspace-scoped Socket.IO broadcasts for the Roadmap module. */

let workspaceIo = null;

export function setWorkspaceIo(io) {
  workspaceIo = io;
}

export function emitRoadmapEvent(workspaceId, event, payload) {
  if (!workspaceIo || !workspaceId) return;
  workspaceIo.to(`workspace:${workspaceId}`).emit(event, payload);
}
