import type { AccessInfo, WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { canWrite } from "@/lib/workspaceAccess";

/**
 * Custom productivity/dashboard write checks.
 * When `previewRole` is a read-only persona, hide mutations even if the signed-in user's API envelope is stronger.
 * Missing workspace context keeps prior demo behaviour (allowed in UI; API still enforces).
 */
export function customSectorWriteAllowed(
  ctx: WorkspaceContext | undefined,
  previewRole: WorkspaceRole | undefined,
  capability: keyof AccessInfo["capabilities"],
): boolean {
  if (previewRole === "viewer" || previewRole === "student") return false;
  return canWrite(ctx, capability);
}
