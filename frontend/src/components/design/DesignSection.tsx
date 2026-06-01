import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { getDesignPersona } from "@/modules/design/designRoles";
import type { WorkspaceRole } from "@/lib/api";
import { MessagingSection } from "@/components/dashboard/messaging";
import { DesignKanban } from "./DesignKanban";
import { ClientSection } from "./client/ClientSection";
import {
  DesignCalendarPanel,
  DesignAssetsPanel,
  DesignRevisionsPanel,
  DesignTeamsPanel,
  DesignRolePreviewPanel,
  DesignPlaceholderPanel,
} from "./DesignPanels";
import { MarketingSection } from "./marketing/MarketingSection";
import { DesignerSection } from "./designer/DesignerSection";
import { DesignProjectManagerSection } from "./DesignProjectManagerSection";
import {
  DesignFoundationSection,
  isDesignFoundationView,
} from "./foundation";

function resolveRole(
  workspaceContext: WorkspaceContext | undefined,
  previewRole?: WorkspaceRole,
): WorkspaceRole | "tenant-admin" {
  if (previewRole) return previewRole;
  return workspaceContext?.workspaceRole ?? "member";
}

export function DesignSection({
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
  const persona = getDesignPersona(role);

  if (viewKey === "messages") {
    return (
      <MessagingSection
        config={config}
        workspaceId={workspaceId}
        workspaceContext={workspaceContext}
      />
    );
  }

  if (
    workspaceId &&
    persona !== "project_manager" &&
    persona !== "marketing_manager" &&
    persona !== "graphic_designer" &&
    persona !== "client" &&
    isDesignFoundationView(viewKey)
  ) {
    const foundation = (
      <DesignFoundationSection
        viewKey={viewKey}
        workspaceId={workspaceId}
        projectId={projectId}
        persona={persona}
      />
    );
    if (foundation) return foundation;
  }

  switch (persona) {
    case "project_manager":
      return (
        <DesignProjectManagerSection
          config={config}
          viewKey={viewKey}
          workspaceId={workspaceId}
          workspaceContext={workspaceContext}
          projectId={projectId}
          previewRole={previewRole}
        />
      );
    case "graphic_designer":
      if (viewKey === "assets") {
        return <DesignAssetsPanel workspaceId={workspaceId} role={role} />;
      }
      if (viewKey === "revisions") {
        return <DesignRevisionsPanel workspaceId={workspaceId} role={role} />;
      }
      if (viewKey === "calendar") {
        return <DesignCalendarPanel workspaceId={workspaceId} role={role} />;
      }
      return (
        <DesignerSection
          config={config}
          viewKey={viewKey}
          workspaceId={workspaceId}
          workspaceContext={workspaceContext}
        />
      );
    case "marketing_manager":
      if (
        [
          "marketing-plan",
          "budget",
          "calendar-events",
          "reports",
          "team-coordination",
          "creative-branding",
          "budget-spending",
          "content-calendar",
          "scheduled-posts",
          "creative-requests",
        ].includes(viewKey)
      ) {
        return (
          <MarketingSection
            config={config}
            viewKey={viewKey}
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
          />
        );
      }
      return (
        <MarketingSection
          config={config}
          viewKey={viewKey}
          workspaceId={workspaceId}
          workspaceContext={workspaceContext}
        />
      );
    case "client":
      return (
        <ClientSection
          config={config}
          viewKey={viewKey}
          workspaceId={workspaceId}
          workspaceContext={workspaceContext}
        />
      );
  }

  if (role === "admin" || role === "tenant-admin") {
    if (viewKey === "role-preview") {
      return <DesignRolePreviewPanel workspaceId={workspaceId} sector={sector} role={role} />;
    }
    if (viewKey === "permissions" || viewKey === "finance") {
      return <DesignPlaceholderPanel title={viewKey === "permissions" ? "User permissions" : "Financial overview"} />;
    }
  }

  return <DesignPlaceholderPanel title={viewKey} />;
}
