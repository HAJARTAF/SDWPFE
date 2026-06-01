import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { MessagingSection } from "@/components/dashboard/messaging";
import { useSocialMediaHub } from "@/modules/design/useSocialMediaHub";
import { SmHome } from "./SmHome";
import { SmCalendar } from "./SmCalendar";
import {
  SmScheduledPosts,
  SmCampaigns,
  SmCreativeRequests,
  SmAssets,
  SmAnalytics,
  SmNotifications,
} from "./SocialMediaPanels";
import { SmBudgetSpending } from "./SmBudgetSpending";
import { MyDailyWorkflow } from "./MyDailyWorkflow";

export function SocialMediaSection({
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
  const { hub } = useSocialMediaHub(workspaceId);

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
      return <SmHome hub={hub} workspaceId={workspaceId} sector={sector} />;
    case "daily-workflow":
      return <MyDailyWorkflow workspaceId={workspaceId} />;
    case "content-calendar":
      return <SmCalendar workspaceId={workspaceId} />;
    case "scheduled-posts":
      return <SmScheduledPosts workspaceId={workspaceId} />;
    case "campaigns":
      return <SmCampaigns workspaceId={workspaceId} />;
    case "creative-requests":
      return <SmCreativeRequests workspaceId={workspaceId} />;
    case "assets":
      return <SmAssets workspaceId={workspaceId} />;
    case "analytics":
      return <SmAnalytics workspaceId={workspaceId} />;
    case "budget-spending":
      return <SmBudgetSpending workspaceId={workspaceId} />;
    case "notifications":
      return <SmNotifications workspaceId={workspaceId} />;
    default:
      return <SmHome hub={hub} workspaceId={workspaceId} sector={sector} />;
  }
}
