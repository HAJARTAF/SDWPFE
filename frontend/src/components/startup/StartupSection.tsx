import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import type { WorkspaceRole } from "@/lib/api";
import { getStartupPersona } from "@/modules/startup/startupRoles";
import { useStartupHub } from "@/modules/startup/useStartupHub";
import { StartupProjectProvider } from "@/modules/startup/StartupProjectContext";
import { StartupLoading, StartupEmpty } from "@/modules/startup/startupShared";
import { MessagingSection } from "@/components/dashboard/messaging";
import { SectorPlaceholder } from "@/components/dashboard/SectorPlaceholder";
import { StartupDashboard } from "./StartupDashboard";
import { StartupDeveloperDashboard } from "./StartupDeveloperDashboard";
import { StartupProjects } from "./StartupProjects";
import { StartupRoadmap } from "./StartupRoadmap";
import { StartupSprintBoard } from "./StartupSprintBoard";
import { StartupTasks } from "./StartupTasks";
import { StartupBugs } from "./StartupBugs";
import { StartupDeployments } from "./StartupDeployments";
import { StartupMeetings } from "./StartupMeetings";
import { StartupKpis } from "./StartupKpis";
import { StartupReports } from "./StartupReports";
import { StartupNotifications } from "./StartupNotifications";
import { StartupTeam } from "./StartupTeam";
import { StartupFunding } from "./StartupFunding";
import { StartupWorkflow } from "./StartupWorkflow";
import { StartupDocs } from "./StartupDocs";
import { StartupAnalyticsView } from "./StartupAnalytics";
import { StartupInvestorOverview } from "./StartupInvestorOverview";
import { StartupProjectBar } from "./StartupProjectBar";

function resolveRole(
  workspaceContext: WorkspaceContext | undefined,
  previewRole?: WorkspaceRole,
): WorkspaceRole | "tenant-admin" {
  if (previewRole) return previewRole;
  return workspaceContext?.workspaceRole ?? "member";
}

const PROJECT_LINKED_VIEWS = new Set([
  "tasks",
  "sprints",
  "bugs",
  "deployments",
  "roadmap",
  "milestones",
  "specs",
  "docs",
  "kpi",
  "projects",
  "product",
]);

function StartupWorkspaceViews({
  viewKey,
  workspaceId,
  persona,
  hub,
  sector,
  onHubRefresh,
}: {
  viewKey: string;
  workspaceId: string;
  persona: ReturnType<typeof getStartupPersona>;
  hub: NonNullable<ReturnType<typeof useStartupHub>["hub"]>;
  sector: string;
  onHubRefresh?: () => Promise<void>;
}) {
  const readOnlyRoadmap = persona === "investor";
  const showProjectBar = PROJECT_LINKED_VIEWS.has(viewKey);

  const content = (() => {
    switch (viewKey) {
      case "overview":
        if (persona === "investor") {
          return <StartupInvestorOverview hub={hub} />;
        }
        if (persona === "developer") {
          return (
            <StartupDeveloperDashboard hub={hub} workspaceId={workspaceId} sector={sector} />
          );
        }
        return (
          <StartupDashboard hub={hub} workspaceId={workspaceId} sector={sector} />
        );
      case "roadmap":
      case "milestones":
        return (
          <StartupRoadmap workspaceId={workspaceId} readOnly={readOnlyRoadmap} />
        );
      case "projects":
      case "product":
        return (
          <StartupProjects
            workspaceId={workspaceId}
            persona={persona}
            readOnly={persona === "investor" || persona === "developer"}
          />
        );
      case "team":
        return <StartupTeam hub={hub} workspaceId={workspaceId} />;
      case "meetings":
      case "calendar":
        return <StartupMeetings workspaceId={workspaceId} />;
      case "funding":
      case "investors":
        return (
          <StartupFunding
            hub={hub}
            workspaceId={workspaceId}
            persona={persona}
            onHubRefresh={onHubRefresh}
          />
        );
      case "kpi":
        return (
          <StartupKpis
            workspaceId={workspaceId}
            readOnly={persona === "investor"}
          />
        );
      case "reports":
        return (
          <StartupReports
            workspaceId={workspaceId}
            canGenerate={persona === "founder" || persona === "product_manager"}
          />
        );
      case "deployments":
      case "releases":
        return (
          <StartupDeployments
            workspaceId={workspaceId}
            canCreate={
              persona === "founder" || persona === "product_manager" || persona === "developer"
            }
          />
        );
      case "analytics":
        return <StartupAnalyticsView workspaceId={workspaceId} />;
      case "notifications":
        return <StartupNotifications workspaceId={workspaceId} />;
      case "sprints":
        return <StartupSprintBoard workspaceId={workspaceId} />;
      case "tasks":
        return <StartupTasks workspaceId={workspaceId} persona={persona} />;
      case "bugs":
        if (persona === "investor") {
          return <StartupEmpty message="This view is not available for your role." />;
        }
        return <StartupBugs workspaceId={workspaceId} />;
      case "specs":
        return (
          <StartupDocs workspaceId={workspaceId} docType="product" />
        );
      case "docs":
        return <StartupDocs workspaceId={workspaceId} docType="technical" />;
      case "workflow":
        return (
          <StartupWorkflow
            workspaceId={workspaceId}
            mode={persona === "developer" ? "developer" : "pm"}
          />
        );
      case "daily-log":
        return (
          <StartupWorkflow workspaceId={workspaceId} mode="developer" />
        );
      default:
        return (
          <SectorPlaceholder
            title="Coming soon"
            description={`The "${viewKey}" view is not configured for startup workspaces.`}
          />
        );
    }
  })();

  return (
    <div className="space-y-6">
      {showProjectBar ? <StartupProjectBar showQuickLinks={viewKey !== "projects" && viewKey !== "product"} /> : null}
      {content}
    </div>
  );
}

export function StartupSection({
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
  const persona = getStartupPersona(role);
  const { hub, loading, error, refresh } = useStartupHub(workspaceId);

  if (viewKey === "messages") {
    return (
      <MessagingSection
        config={config}
        workspaceId={workspaceId}
        workspaceContext={workspaceContext}
      />
    );
  }

  if (!workspaceId) {
    return (
      <SectorPlaceholder
        title="Select a workspace"
        description="Open a startup workspace to use projects, sprints, and team presence."
      />
    );
  }

  if (loading && !hub) return <StartupLoading />;
  if (error && !hub) {
    return <StartupEmpty message={error} />;
  }
  if (!hub) return <StartupEmpty message="Unable to load workspace data." />;

  return (
    <StartupProjectProvider workspaceId={workspaceId} sector={sector} projectId={projectId}>
      <StartupWorkspaceViews
        viewKey={viewKey}
        workspaceId={workspaceId}
        persona={persona}
        hub={hub}
        sector={sector}
        onHubRefresh={refresh}
      />
    </StartupProjectProvider>
  );
}
