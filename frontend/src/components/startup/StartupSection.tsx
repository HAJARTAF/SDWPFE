import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import type { WorkspaceRole } from "@/lib/api";
import { getStartupPersona } from "@/modules/startup/startupRoles";
import { useStartupHub } from "@/modules/startup/useStartupHub";
import { StartupProjectProvider, useStartupProject } from "@/modules/startup/StartupProjectContext";
import { StartupLoading, StartupEmpty } from "@/modules/startup/startupShared";
import { MessagingSection } from "@/components/dashboard/messaging";
import { SectorPlaceholder } from "@/components/dashboard/SectorPlaceholder";
import { StartupDashboard } from "./StartupDashboard";
import { StartupDeveloperDashboard } from "./StartupDeveloperDashboard";
import { StartupProjects } from "./StartupProjects";
import { WorkspaceRoadmap } from "@/components/roadmap/WorkspaceRoadmap";
import { StartupTasks } from "./StartupTasks";
import { StartupBugs } from "./StartupBugs";
import { StartupDeployments } from "./StartupDeployments";
import { StartupMeetings } from "./StartupMeetings";
import { StartupKpis } from "./StartupKpis";
import { StartupReports } from "./StartupReports";
import { StartupNotifications } from "./StartupNotifications";
import { StartupTeam } from "./StartupTeam";
import { StartupWorkflow } from "./StartupWorkflow";
import { StartupDocs } from "./StartupDocs";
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
  workspaceContext,
  persona,
  hub,
  sector,
  projectId,
}: {
  viewKey: string;
  workspaceId: string;
  workspaceContext?: WorkspaceContext;
  persona: ReturnType<typeof getStartupPersona>;
  hub: NonNullable<ReturnType<typeof useStartupHub>["hub"]>;
  sector: string;
  projectId?: string;
}) {
  const { activeProjectId } = useStartupProject();
  const readOnlyRoadmap = persona === "client";
  const canManage = persona === "admin_tenant" || persona === "team_leader";
  const resolvedViewKey = viewKey === "sprints" ? "tasks" : viewKey;
  const showProjectBar = PROJECT_LINKED_VIEWS.has(resolvedViewKey);
  const effectiveProjectId = projectId ?? activeProjectId;

  const content = (() => {
    switch (resolvedViewKey) {
      case "overview":
        if (persona === "client") {
          return <StartupInvestorOverview hub={hub} />;
        }
        if (persona === "member") {
          return <StartupDeveloperDashboard hub={hub} workspaceId={workspaceId} sector={sector} />;
        }
        return <StartupDashboard hub={hub} workspaceId={workspaceId} sector={sector} />;
      case "roadmap":
      case "milestones":
        return (
          <WorkspaceRoadmap
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            projectId={effectiveProjectId}
            readOnly={readOnlyRoadmap}
            startupPersona={persona}
            requireProjectLink
            sector={sector}
          />
        );
      case "projects":
      case "product":
        return (
          <StartupProjects
            workspaceId={workspaceId}
            persona={persona}
            readOnly={persona === "client" || persona === "member"}
          />
        );
      case "team":
        return <StartupTeam hub={hub} workspaceId={workspaceId} canManage={canManage} />;
      case "meetings":
      case "calendar":
        return <StartupMeetings workspaceId={workspaceId} />;
      case "kpi":
        return <StartupKpis workspaceId={workspaceId} readOnly={persona === "client"} />;
      case "reports":
        return <StartupReports workspaceId={workspaceId} canGenerate={canManage} />;
      case "deployments":
      case "releases":
        return (
          <StartupDeployments
            workspaceId={workspaceId}
            canCreate={canManage || persona === "member"}
          />
        );
      case "notifications":
        return <StartupNotifications workspaceId={workspaceId} sector={sector} />;
      case "tasks":
        return <StartupTasks workspaceId={workspaceId} persona={persona} />;
      case "bugs":
        if (persona === "client") {
          return <StartupEmpty message="This view is not available for your role." />;
        }
        return <StartupBugs workspaceId={workspaceId} />;
      case "specs":
        return <StartupDocs workspaceId={workspaceId} docType="product" />;
      case "docs":
        return <StartupDocs workspaceId={workspaceId} docType="technical" />;
      case "workflow":
        return (
          <StartupWorkflow
            workspaceId={workspaceId}
            mode={persona === "member" ? "developer" : "pm"}
          />
        );
      case "daily-log":
        return <StartupWorkflow workspaceId={workspaceId} mode="developer" />;
      default:
        return (
          <SectorPlaceholder
            title="Coming soon"
            description={`The "${resolvedViewKey}" view is not configured for startup workspaces.`}
          />
        );
    }
  })();

  return (
    <div className="space-y-6">
      {showProjectBar ? (
        <StartupProjectBar showQuickLinks={resolvedViewKey !== "projects" && resolvedViewKey !== "product"} />
      ) : null}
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
  conversationId,
  previewRole,
}: {
  config: SectorConfig;
  viewKey: string;
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  projectId?: string;
  conversationId?: string;
  previewRole?: WorkspaceRole;
}) {
  const sector = config.id;
  const role = resolveRole(workspaceContext, previewRole);
  const persona = getStartupPersona(role);
  const { hub, loading, error } = useStartupHub(workspaceId);

  if (viewKey === "messages") {
    if (!workspaceId) {
      return (
        <SectorPlaceholder
          title="Select a workspace"
          description="Open a startup workspace to use messaging."
        />
      );
    }
    return (
      <StartupProjectProvider workspaceId={workspaceId} sector={sector} projectId={projectId}>
        <MessagingSection
          config={config}
          workspaceId={workspaceId}
          workspaceContext={workspaceContext}
          initialConversationId={conversationId}
          initialProjectId={projectId}
        />
      </StartupProjectProvider>
    );
  }

  if (!workspaceId) {
    return (
      <SectorPlaceholder
        title="Select a workspace"
        description="Open a startup workspace to use projects, tasks, and team presence."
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
        workspaceContext={workspaceContext}
        persona={persona}
        hub={hub}
        sector={sector}
        projectId={projectId}
      />
    </StartupProjectProvider>
  );
}
