import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { MessagingSection } from "@/components/dashboard/messaging";
import { useMarketingHub } from "@/modules/design/useMarketingHub";
import { MkHome } from "./MkHome";
import { MkBudgetCenter } from "./MkBudgetCenter";
import { MkMarketingPlan } from "./MkMarketingPlan";
import {
  MkCampaigns,
  MkCalendar,
  MkReports,
  MkTeam,
  MkCreative,
  MkAnalytics,
  MkApprovals,
  MkResources,
  MkNotifications,
} from "./MarketingPanels";
import { MkContentCalendar } from "./MkContentCalendar";
import { MkCreativeRequests } from "./MkCreativeRequests";
import { MyDailyWorkflow } from "./MyDailyWorkflow";

export function MarketingSection({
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
  const { hub, isOffline, isLoading, isConnected, apiError, refresh } =
    useMarketingHub(workspaceId);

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
    case "daily-workflow":
      return <MyDailyWorkflow workspaceId={workspaceId} />;
    case "overview":
      return (
        <MkHome
          hub={hub}
          workspaceId={workspaceId}
          sector={sector}
          isOffline={isOffline}
          isLoading={isLoading}
          isConnected={isConnected}
          apiError={apiError}
          onRetry={() => void refresh()}
        />
      );
    case "campaigns":
      return <MkCampaigns workspaceId={workspaceId} />;
    case "content-calendar":
      return <MkContentCalendar workspaceId={workspaceId} />;
    case "creative-requests":
      return <MkCreativeRequests workspaceId={workspaceId} />;
    case "marketing-plan":
      return <MkMarketingPlan workspaceId={workspaceId} />;
    case "budget":
      return <MkBudgetCenter workspaceId={workspaceId} sector={sector} />;
    case "calendar-events":
      return <MkCalendar workspaceId={workspaceId} />;
    case "reports":
      return <MkReports workspaceId={workspaceId} />;
    case "team-coordination":
      return <MkTeam workspaceId={workspaceId} />;
    case "creative-branding":
      return <MkCreative workspaceId={workspaceId} />;
    case "analytics":
      return <MkAnalytics hub={hub} isOffline={isOffline} />;
    case "approvals":
      return <MkApprovals workspaceId={workspaceId} />;
    case "resources":
      return <MkResources workspaceId={workspaceId} />;
    case "notifications":
      return (
        <MkNotifications hub={hub} workspaceId={workspaceId} onRefresh={() => void refresh()} />
      );
    default:
      return (
        <MkHome
          hub={hub}
          workspaceId={workspaceId}
          sector={sector}
          isOffline={isOffline}
          isLoading={isLoading}
          isConnected={isConnected}
          apiError={apiError}
          onRetry={() => void refresh()}
        />
      );
  }
}
