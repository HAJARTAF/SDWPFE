import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import type { WorkspaceRole } from "@/lib/api";
import { MessagingSection } from "@/components/dashboard/messaging";
import { PmOverview } from "./pm/PmOverview";
import { PmProjects } from "./pm/PmProjects";
import { PmKanban } from "./pm/PmKanban";
import { PmCalendarReview } from "./pm/PmCalendarReview";
import { PmWorkflowCalendar } from "./pm/PmWorkflowCalendar";
import { PmTasks } from "./pm/PmTasks";
import { PmClients } from "./pm/PmClients";
import { PmAnalytics } from "./pm/PmAnalytics";
import { PmDeliverables } from "./pm/PmDeliverables";
import { PmNotifications } from "./pm/PmNotifications";
import { PmApprovalCenter } from "./pm/PmApprovalCenter";
import { PmDiscussionsHub } from "./pm/PmDiscussionsHub";
import { PmTeamActivityPage } from "./pm/PmTeamActivityPage";

function resolveRole(
  workspaceContext: WorkspaceContext | undefined,
  previewRole?: WorkspaceRole,
): WorkspaceRole | "tenant-admin" {
  if (previewRole) return previewRole;
  return workspaceContext?.workspaceRole ?? "member";
}

export function DesignProjectManagerSection({
  config,
  viewKey,
  workspaceId,
  workspaceContext,
  projectId,
  previewRole,
}: {
  config: SectorConfig;
  viewKey: string;
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  projectId?: string;
  previewRole?: WorkspaceRole;
}) {
  const sector = config.id;
  const role = resolveRole(workspaceContext, previewRole);

  if (viewKey === "messages") {
    return (
      <MessagingSection
        config={config}
        workspaceId={workspaceId}
        workspaceContext={workspaceContext}
      />
    );
  }

  switch (viewKey) {
    case "overview":
      return <PmOverview workspaceId={workspaceId} sector={sector} />;
    case "projects":
      return <PmProjects workspaceId={workspaceId} sector={sector} />;
    case "board":
      return <PmKanban workspaceId={workspaceId} projectId={projectId} role={role} />;
    case "calendar":
    case "calendar-review":
      return <PmCalendarReview workspaceId={workspaceId} />;
    case "workflow":
      return <PmWorkflowCalendar workspaceId={workspaceId} />;
    case "team-activity":
      return <PmTeamActivityPage workspaceId={workspaceId} />;
    case "discussions":
      return <PmDiscussionsHub workspaceId={workspaceId} />;
    case "tasks":
      return <PmTasks workspaceId={workspaceId} projectId={projectId} role={role} />;
    case "clients":
      return <PmClients workspaceId={workspaceId} />;
    case "analytics":
      return <PmAnalytics workspaceId={workspaceId} />;
    case "deliverables":
    case "files":
      return <PmDeliverables workspaceId={workspaceId} />;
    case "notifications":
      return <PmNotifications workspaceId={workspaceId} />;
    case "approval-center":
    case "client-requests":
      return <PmApprovalCenter workspaceId={workspaceId} />;
    default:
      return <PmOverview workspaceId={workspaceId} sector={sector} />;
  }
}
