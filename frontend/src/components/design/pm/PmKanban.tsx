import { DesignKanban } from "../DesignKanban";
import type { WorkspaceRole } from "@/lib/api";

export function PmKanban({
  workspaceId,
  projectId,
  role,
}: {
  workspaceId?: string;
  projectId?: string;
  role: WorkspaceRole | "tenant-admin";
}) {
  return <DesignKanban workspaceId={workspaceId} projectId={projectId} role={role} usePmApi />;
}
