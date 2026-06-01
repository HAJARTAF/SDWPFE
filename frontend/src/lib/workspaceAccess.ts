import type { AccessInfo, Workspace, WorkspaceRole } from "./api";
import type { SectorId } from "@/modules/sectors/types";

/** Workspace + membership passed into dashboard sections. */
export type WorkspaceContext = {
  workspace: Workspace;
  access: AccessInfo;
  workspaceRole: WorkspaceRole;
  roleLabel: string;
  sectorId: SectorId;
};

export function isWorkspaceAdmin(role: WorkspaceRole): boolean {
  return role === "owner" || role === "admin" || role === "manager";
}

/** Student / parent viewer — consultation only, no create or upload actions. */
export function isLearnerReadOnly(ctx?: WorkspaceContext): boolean {
  if (!ctx) return false;
  return ctx.workspaceRole === "student" || ctx.workspaceRole === "viewer";
}

export function canWrite(
  ctx: WorkspaceContext | undefined,
  capability: keyof AccessInfo["capabilities"],
): boolean {
  if (!ctx) return true;
  if (isLearnerReadOnly(ctx)) return false;
  return ctx.access.capabilities[capability] === true;
}
