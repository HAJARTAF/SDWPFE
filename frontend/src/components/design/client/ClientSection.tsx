import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { MessagingSection } from "@/components/dashboard/messaging";
import { useClientHub } from "@/modules/design/useClientHub";
import { ClHome } from "./ClHome";
import { ClProgress } from "./ClProgress";
import { ClDeliverables } from "./ClDeliverables";
import { ClTimeline } from "./ClTimeline";
import { ClCalendar } from "./ClCalendar";
import { ClFeedback } from "./ClFeedback";
import { ClDownloads } from "./ClDownloads";
import { ClNotifications } from "./ClNotifications";

export function ClientSection({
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
  const { hub, isOffline, refresh } = useClientHub(workspaceId);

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
    case "project-progress":
      return viewKey === "project-progress" ? (
        <ClProgress hub={hub} />
      ) : (
        <ClHome hub={hub} workspaceId={workspaceId} sector={sector} />
      );
    case "deliverables":
      return <ClDeliverables hub={hub} />;
    case "timeline":
      return <ClTimeline hub={hub} />;
    case "calendar":
      return <ClCalendar hub={hub} />;
    case "feedback-requests":
    case "feedback":
      return <ClFeedback workspaceId={workspaceId} />;
    case "downloads":
    case "files":
      return <ClDownloads hub={hub} />;
    case "notifications":
      return (
        <ClNotifications
          hub={hub}
          workspaceId={workspaceId}
          isOffline={isOffline}
          onRefresh={() => void refresh()}
        />
      );
    default:
      return <ClHome hub={hub} workspaceId={workspaceId} sector={sector} />;
  }
}
