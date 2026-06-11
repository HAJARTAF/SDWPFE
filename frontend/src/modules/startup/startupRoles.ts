import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Map,
  FolderKanban,
  Users,
  Calendar,
  Target,
  FileText,
  MessageSquare,
  Bell,
  CheckCircle2,
  Bug,
  BookOpen,
  ClipboardList,
} from "lucide-react";
import type { WorkspaceRole } from "@/lib/api";

export type StartupPersona = "admin_tenant" | "team_leader" | "member" | "client";

export type StartupSidebarItem = { key: string; label: string; icon: LucideIcon };

export function getStartupPersona(role: WorkspaceRole | "tenant-admin"): StartupPersona {
  switch (role) {
    case "owner":
    case "admin":
    case "tenant-admin":
      return "admin_tenant";
    case "manager":
      return "team_leader";
    case "member":
      return "member";
    case "viewer":
      return "client";
    default:
      return "member";
  }
}

const LEADER_SIDEBAR: StartupSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "roadmap", label: "Roadmap", icon: Map },
  { key: "projects", label: "Projects", icon: FolderKanban },
  { key: "team", label: "Team management", icon: Users },
  { key: "tasks", label: "Tasks", icon: CheckCircle2 },
  { key: "bugs", label: "Bugs", icon: Bug },
  { key: "meetings", label: "Meetings", icon: Calendar },
  { key: "kpi", label: "KPIs", icon: Target },
  { key: "reports", label: "Reports", icon: FileText },
  { key: "messages", label: "Messages", icon: MessageSquare },
  { key: "notifications", label: "Notifications", icon: Bell },
];

const MEMBER_SIDEBAR: StartupSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "projects", label: "My projects", icon: FolderKanban },
  { key: "roadmap", label: "Roadmap", icon: Map },
  { key: "tasks", label: "Tasks", icon: CheckCircle2 },
  { key: "bugs", label: "Bugs", icon: Bug },
  { key: "meetings", label: "Meetings", icon: Calendar },
  { key: "specs", label: "Product specs", icon: BookOpen },
  { key: "docs", label: "Technical docs", icon: BookOpen },
  { key: "daily-log", label: "Daily log", icon: ClipboardList },
  { key: "messages", label: "Messages", icon: MessageSquare },
  { key: "notifications", label: "Notifications", icon: Bell },
];

const CLIENT_SIDEBAR: StartupSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "roadmap", label: "Roadmap", icon: Map },
  { key: "kpi", label: "KPIs", icon: Target },
  { key: "reports", label: "Reports", icon: FileText },
  { key: "messages", label: "Messages", icon: MessageSquare },
];

export const STARTUP_SIDEBAR_BY_PERSONA: Record<StartupPersona, StartupSidebarItem[]> = {
  admin_tenant: LEADER_SIDEBAR,
  team_leader: LEADER_SIDEBAR,
  member: MEMBER_SIDEBAR,
  client: CLIENT_SIDEBAR,
};

export function getStartupSidebarForRole(role: WorkspaceRole | "tenant-admin") {
  return STARTUP_SIDEBAR_BY_PERSONA[getStartupPersona(role)];
}
