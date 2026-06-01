import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import type { WorkspaceRole } from "@/lib/api";
import { getHrPersona, getHrSidebarForRole } from "@/modules/hr/hrRoles";
import { useHrHub } from "@/modules/hr/useHrHub";
import { HrLoading, HrEmpty } from "@/modules/hr/hrShared";
import { SectorPlaceholder } from "@/components/dashboard/SectorPlaceholder";
import { HrOverview } from "./hr-manager/HrOverview";
import { HrEmployees } from "./hr-manager/HrEmployees";
import { HrAttendance } from "./hr-manager/HrAttendance";
import { HrPayroll } from "./hr-manager/HrPayroll";
import { HrLeaves } from "./hr-manager/HrLeaves";
import { HrRecruitment } from "./hr-manager/HrRecruitment";
import { HrDocuments } from "./hr-manager/HrDocuments";
import { HrEvaluations } from "./hr-manager/HrEvaluations";
import { HrRequests } from "./hr-manager/HrRequests";
import { HrAnalytics } from "./hr-manager/HrAnalytics";
import { HrMeetings } from "./hr-manager/HrMeetings";
import { EmployeeHome } from "./employee/EmployeeHome";
import { EmployeeAttendance } from "./employee/EmployeeAttendance";
import { EmployeeSalary } from "./employee/EmployeeSalary";
import { EmployeeLeaves } from "./employee/EmployeeLeaves";
import { EmployeeDocuments } from "./employee/EmployeeDocuments";
import { EmployeeTasks } from "./employee/EmployeeTasks";
import { EmployeeProfile } from "./employee/EmployeeProfile";
import { EmployeeRequests } from "./employee/EmployeeRequests";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { useCallback, useEffect, useState } from "react";
import { api, type HrNotification } from "@/lib/api";
import { HrPageHeader } from "@/modules/hr/hrShared";

function resolveRole(
  workspaceContext: WorkspaceContext | undefined,
  previewRole?: WorkspaceRole,
  navRole?: WorkspaceRole | "tenant-admin",
): WorkspaceRole | "tenant-admin" {
  if (previewRole) return previewRole;
  if (workspaceContext?.workspaceRole) return workspaceContext.workspaceRole;
  if (navRole && navRole !== "tenant-admin") return navRole;
  return "member";
}

function normalizeHrViewKey(viewKey: string): string {
  const key = viewKey.trim().toLowerCase();
  if (key === "employee" || key === "staff") return "employees";
  if (key === "meeting") return "meetings";
  return key;
}

function hrViewLabel(viewKey: string, role: WorkspaceRole | "tenant-admin"): string {
  const item = getHrSidebarForRole(role).find((i) => i.key === viewKey);
  if (item) return item.label;
  return viewKey.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const HR_MANAGER_ONLY_VIEWS = new Set([
  "employees",
  "team",
  "recruitment",
  "evaluations",
  "analytics",
  "meetings",
  "calendar",
]);

function HrNotificationsPanel({
  workspaceId,
  initial,
}: {
  workspaceId: string;
  initial: HrNotification[];
}) {
  const [items, setItems] = useState(initial);

  async function markRead() {
    await api.hr.markNotificationsRead(
      workspaceId,
      items.filter((n) => !n.readAt).map((n) => n.id),
    );
    const { notifications } = await api.hr.listNotifications(workspaceId);
    setItems(notifications);
  }

  return (
    <div className="space-y-6">
      <HrPageHeader title="Notifications" />
      {items.length > 0 ? (
        <Button variant="outline" size="sm" onClick={markRead}>
          Mark all read
        </Button>
      ) : null}
      <Panel title="Inbox">
        {items.length === 0 ? (
          <HrEmpty message="No notifications." />
        ) : (
          <ul className="space-y-2 text-sm">
            {items.map((n) => (
              <li key={n.id} className="rounded border border-border p-2">
                <p className="font-medium">{n.title}</p>
                {n.body ? <p className="text-muted-foreground">{n.body}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function HrSettingsPanel() {
  return (
    <div className="space-y-6">
      <HrPageHeader
        title="Settings"
        description="Workspace HR settings are managed at the tenant level."
      />
      <HrEmpty message="No additional HR settings in this workspace yet." />
    </div>
  );
}

export function HRSection({
  config,
  viewKey,
  workspaceId,
  workspaceContext,
  previewRole,
  navRole,
}: {
  config: SectorConfig;
  viewKey: string;
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
  /** Sidebar/nav role from the dashboard shell (used when workspace context is not ready). */
  navRole?: WorkspaceRole | "tenant-admin";
}) {
  const normalizedView = normalizeHrViewKey(viewKey);
  const role = resolveRole(workspaceContext, previewRole, navRole);
  const persona = getHrPersona(role);
  const { hub, loading, error, refresh } = useHrHub(workspaceId);

  if (!workspaceId) {
    return (
      <SectorPlaceholder
        title="Select a workspace"
        description="Open an HR workspace from your home page to manage employees, payroll, and people operations."
      />
    );
  }

  if (loading && !hub) return <HrLoading />;
  if (error) {
    return (
      <div className="space-y-3">
        <HrEmpty message={error} />
        <Button variant="outline" size="sm" onClick={() => refresh()}>
          Retry
        </Button>
      </div>
    );
  }
  if (!hub) return <HrEmpty message="Unable to load HR data." />;

  const sector = config.id;

  if (normalizedView === "notifications") {
    return <HrNotificationsPanel workspaceId={workspaceId} initial={hub.notifications} />;
  }

  if (persona === "employee" && HR_MANAGER_ONLY_VIEWS.has(normalizedView)) {
    return (
      <SectorPlaceholder
        title={hrViewLabel(normalizedView, role)}
        description="This section is for HR managers. Use Overview, Attendance, Salary, or Requests from the sidebar."
      />
    );
  }

  if (persona === "hr_manager") {
    switch (normalizedView) {
      case "overview":
        return <HrOverview hub={hub} workspaceId={workspaceId} sector={sector} />;
      case "employees":
      case "team":
        return <HrEmployees workspaceId={workspaceId} workspaceContext={workspaceContext} />;
      case "attendance":
        return <HrAttendance workspaceId={workspaceId} />;
      case "payroll":
        return <HrPayroll workspaceId={workspaceId} />;
      case "leaves":
        return <HrLeaves workspaceId={workspaceId} />;
      case "recruitment":
        return <HrRecruitment workspaceId={workspaceId} />;
      case "documents":
        return <HrDocuments workspaceId={workspaceId} />;
      case "evaluations":
        return <HrEvaluations workspaceId={workspaceId} />;
      case "requests":
        return <HrRequests workspaceId={workspaceId} />;
      case "meetings":
      case "calendar":
        return <HrMeetings workspaceId={workspaceId} />;
      case "analytics":
        return <HrAnalytics workspaceId={workspaceId} />;
      case "settings":
        return <HrSettingsPanel />;
      default:
        break;
    }
  } else {
    switch (normalizedView) {
      case "overview":
        return <EmployeeHome hub={hub} workspaceId={workspaceId} sector={sector} />;
      case "attendance":
        return <EmployeeAttendance workspaceId={workspaceId} />;
      case "salary":
      case "payroll":
        return <EmployeeSalary workspaceId={workspaceId} />;
      case "leaves":
        return <EmployeeLeaves workspaceId={workspaceId} />;
      case "requests":
        return <EmployeeRequests workspaceId={workspaceId} />;
      case "documents":
        return <EmployeeDocuments workspaceId={workspaceId} />;
      case "tasks":
        return <EmployeeTasks workspaceId={workspaceId} />;
      case "profile":
      case "settings":
        return <EmployeeProfile workspaceId={workspaceId} />;
      default:
        break;
    }
  }

  return (
    <SectorPlaceholder
      title={hrViewLabel(normalizedView, role)}
      description={`The "${normalizedView}" view is not available for your role in this workspace.`}
    />
  );
}
