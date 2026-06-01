import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { MessagingSection } from "@/components/dashboard/messaging";
import { useDesignerHub } from "@/modules/design/useDesignerHub";
import { GdHome } from "./GdHome";
import { GdTasks } from "./GdTasks";
import { GdUploadCenter } from "./GdUploadCenter";
import { GdAssets } from "./GdAssets";
import { GdRevisions } from "./GdRevisions";
import { GdCalendar } from "./GdCalendar";
import { GdApprovals } from "./GdApprovals";
import { GdProjects } from "./GdProjects";
import { GdNotifications } from "./GdNotifications";
import { GdFeedback } from "./GdFeedback";
import { MyDailyWorkflow } from "./MyDailyWorkflow";

export function DesignerSection({
  config,
  viewKey,
  workspaceId,
  workspaceContext,
}: {
  config: SectorConfig;
  viewKey: string;
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
}) {
  const sector = config.id;
  const { hub, isOffline, refresh } = useDesignerHub(workspaceId);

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
      return <GdHome hub={hub} workspaceId={workspaceId} sector={sector} />;
    case "daily-workflow":
    case "workflow":
      return <MyDailyWorkflow workspaceId={workspaceId} />;
    case "feedback":
      return (
        <GdFeedback
          hub={hub}
          workspaceId={workspaceId}
          isOffline={isOffline}
          onRefresh={() => void refresh()}
        />
      );
    case "design-tasks":
      return (
        <GdTasks
          hub={hub}
          workspaceId={workspaceId}
          sector={sector}
          isOffline={isOffline}
          onRefresh={() => void refresh()}
        />
      );
    case "upload-center":
    case "uploads":
      return (
        <GdUploadCenter
          hub={hub}
          workspaceId={workspaceId}
          isOffline={isOffline}
          onRefresh={() => void refresh()}
        />
      );
    case "assets":
      return <GdAssets hub={hub} />;
    case "revisions":
      return (
        <GdRevisions
          hub={hub}
          workspaceId={workspaceId}
          isOffline={isOffline}
          onRefresh={() => void refresh()}
        />
      );
    case "calendar":
      return <GdCalendar hub={hub} />;
    case "approvals":
      return (
        <GdApprovals
          hub={hub}
          workspaceId={workspaceId}
          isOffline={isOffline}
          onRefresh={() => void refresh()}
        />
      );
    case "project-workspace":
    case "projects":
      return <GdProjects hub={hub} workspaceId={workspaceId} sector={sector} />;
    case "notifications":
      return (
        <GdNotifications
          hub={hub}
          workspaceId={workspaceId}
          isOffline={isOffline}
          onRefresh={() => void refresh()}
        />
      );
    default:
      return <GdHome hub={hub} workspaceId={workspaceId} sector={sector} />;
  }
}
