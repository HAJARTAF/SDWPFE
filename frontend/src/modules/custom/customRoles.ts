import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  FolderKanban,
  ClipboardList,
  CheckCircle2,
  Calendar,
  Users,
  FolderOpen,
  Link2,
  ClipboardCheck,
  BarChart3,
  MessageSquare,
  Bell,
  Sparkles,
  Activity,
  Settings,
} from "lucide-react";
import type { WorkspaceRole } from "@/lib/api";

export type CustomPersona = "team_leader" | "member" | "viewer" | "client";

export type CustomSidebarItem = { key: string; label: string; icon: LucideIcon };

export function getCustomPersona(role: WorkspaceRole | "tenant-admin"): CustomPersona {
  switch (role) {
    case "owner":
    case "admin":
    case "tenant-admin":
    case "manager":
      return "team_leader";
    case "member":
    case "teacher":
      return "member";
    case "viewer":
      return "viewer";
    default:
      return "member";
  }
}

const LEADER_SIDEBAR: CustomSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "projects", label: "Projects", icon: FolderKanban },
  { key: "board", label: "Kanban", icon: ClipboardList },
  { key: "calendar", label: "Calendar", icon: Calendar },
  { key: "team-activity", label: "Team activity", icon: Activity },
  { key: "member-calendars", label: "Member calendars", icon: Users },
  { key: "approvals", label: "Approvals", icon: ClipboardCheck },
  { key: "team", label: "Team", icon: Users },
  { key: "documents", label: "Files", icon: FolderOpen },
  { key: "resources", label: "Resources", icon: Link2 },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "messages", label: "Messaging", icon: MessageSquare },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "widgets", label: "My Dashboard", icon: Sparkles },
  { key: "settings", label: "Settings", icon: Settings },
];

const MEMBER_SIDEBAR: CustomSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "my-tasks", label: "My tasks", icon: CheckCircle2 },
  { key: "projects", label: "Projects", icon: FolderKanban },
  { key: "board", label: "Kanban", icon: ClipboardList },
  { key: "my-calendar", label: "My calendar", icon: Calendar },
  { key: "daily-log", label: "Daily log", icon: ClipboardList },
  { key: "documents", label: "Files", icon: FolderOpen },
  { key: "resources", label: "Resources", icon: Link2 },
  { key: "messages", label: "Messaging", icon: MessageSquare },
  { key: "notifications", label: "Notifications", icon: Bell },
];

const CLIENT_SIDEBAR: CustomSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "projects", label: "Projects", icon: FolderKanban },
  { key: "calendar", label: "Calendar", icon: Calendar },
  { key: "documents", label: "Files", icon: FolderOpen },
  { key: "resources", label: "Resources", icon: Link2 },
  { key: "messages", label: "Messaging", icon: MessageSquare },
];

export const CUSTOM_SIDEBAR_BY_PERSONA: Record<CustomPersona, CustomSidebarItem[]> = {
  team_leader: LEADER_SIDEBAR,
  member: MEMBER_SIDEBAR,
  viewer: CLIENT_SIDEBAR,
  client: CLIENT_SIDEBAR,
};

export function getCustomSidebar(persona: CustomPersona): CustomSidebarItem[] {
  return CUSTOM_SIDEBAR_BY_PERSONA[persona] ?? MEMBER_SIDEBAR;
}

export function getCustomSidebarForRole(role: WorkspaceRole | "tenant-admin") {
  const persona = getCustomPersona(role);
  return getCustomSidebar(persona);
}
