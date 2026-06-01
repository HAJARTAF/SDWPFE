import { useState } from "react";
import type { DesignPersona } from "@/modules/design/designRoles";
import { DesignDashboard } from "./DesignDashboard";
import { DesignProjects } from "./DesignProjects";
import { DesignProjectDetail } from "./DesignProjectDetail";
import { DesignTasks } from "./DesignTasks";
import { DesignWorkflow } from "./DesignWorkflow";
import { DesignApprovals } from "./DesignApprovals";
import { DesignFiles } from "./DesignFiles";
import { DesignAnalytics } from "./DesignAnalytics";
import { DesignNotifications } from "./DesignNotifications";
import { DesignComments } from "./DesignComments";
const FOUNDATION_VIEWS = new Set([
  "overview",
  "projects",
  "project-detail",
  "tasks",
  "design-tasks",
  "board",
  "workflow",
  "daily-workflow",
  "approvals",
  "approval-center",
  "files",
  "deliverables",
  "upload-center",
  "analytics",
  "notifications",
  "comments",
]);

export function isDesignFoundationView(viewKey: string) {
  return FOUNDATION_VIEWS.has(viewKey);
}

export function DesignFoundationSection({
  viewKey,
  workspaceId,
  projectId: initialProjectId,
  persona,
}: {
  viewKey: string;
  workspaceId?: string;
  projectId?: string;
  persona: DesignPersona;
}) {
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId ?? "");

  const projectId = initialProjectId ?? selectedProjectId;

  switch (viewKey) {
    case "overview":
      return <DesignDashboard workspaceId={workspaceId} />;
    case "projects":
    case "clients":
    case "project-workspace":
      if (projectId) {
        return <DesignProjectDetail workspaceId={workspaceId} projectId={projectId} />;
      }
      return (
        <DesignProjects
          workspaceId={workspaceId}
          onSelectProject={(id) => setSelectedProjectId(id)}
        />
      );
    case "tasks":
    case "design-tasks":
    case "board":
      return <DesignTasks workspaceId={workspaceId} projectId={projectId} />;
    case "workflow":
    case "daily-workflow":
      return <DesignWorkflow workspaceId={workspaceId} />;
    case "approvals":
    case "approval-center":
      return <DesignApprovals workspaceId={workspaceId} />;
    case "files":
    case "deliverables":
    case "upload-center":
      return <DesignFiles workspaceId={workspaceId} projectId={projectId} />;
    case "analytics":
      return <DesignAnalytics workspaceId={workspaceId} />;
    case "notifications":
      return <DesignNotifications workspaceId={workspaceId} />;
    case "comments":
      return <DesignComments workspaceId={workspaceId} projectId={projectId} />;
    default:
      if (persona === "client" && viewKey === "feedback-requests") {
        return <DesignApprovals workspaceId={workspaceId} />;
      }
      return null;
  }
}
