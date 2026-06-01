import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Map,
  FolderKanban,
  Users,
  Calendar,
  Wallet,
  Target,
  FileText,
  Rocket,
  BarChart3,
  MessageSquare,
  Bell,
  Zap,
  CheckCircle2,
  Bug,
  BookOpen,
  ClipboardList,
} from "lucide-react";
import type { WorkspaceRole } from "@/lib/api";

export type StartupPersona = "founder" | "product_manager" | "developer" | "investor";

export type StartupSidebarItem = { key: string; label: string; icon: LucideIcon };

export function getStartupPersona(role: WorkspaceRole | "tenant-admin"): StartupPersona {
  switch (role) {
    case "owner":
    case "admin":
    case "tenant-admin":
      return "founder";
    case "manager":
      return "product_manager";
    case "member":
      return "developer";
    case "viewer":
      return "investor";
    default:
      return "developer";
  }
}

const FOUNDER_SIDEBAR: StartupSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "roadmap", label: "Roadmap", icon: Map },
  { key: "projects", label: "Projects", icon: FolderKanban },
  { key: "team", label: "Team", icon: Users },
  { key: "meetings", label: "Meetings", icon: Calendar },
  { key: "funding", label: "Funding", icon: Wallet },
  { key: "kpi", label: "KPIs", icon: Target },
  { key: "reports", label: "Reports", icon: FileText },
  { key: "deployments", label: "Deployments", icon: Rocket },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "messages", label: "Messages", icon: MessageSquare },
  { key: "notifications", label: "Notifications", icon: Bell },
];

/** Same nav as founders: full command center for roadmap, team, runway, KPIs, and shipping. */
const PM_SIDEBAR: StartupSidebarItem[] = [...FOUNDER_SIDEBAR];

const DEVELOPER_SIDEBAR: StartupSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "projects", label: "My projects", icon: FolderKanban },
  { key: "tasks", label: "Tasks", icon: CheckCircle2 },
  { key: "sprints", label: "Sprint board", icon: Zap },
  { key: "bugs", label: "Bugs", icon: Bug },
  { key: "deployments", label: "Deployments", icon: Rocket },
  { key: "specs", label: "Product specs", icon: BookOpen },
  { key: "docs", label: "Technical docs", icon: BookOpen },
  { key: "daily-log", label: "Daily log", icon: ClipboardList },
  { key: "messages", label: "Messages", icon: MessageSquare },
  { key: "notifications", label: "Notifications", icon: Bell },
];

const INVESTOR_SIDEBAR: StartupSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "roadmap", label: "Roadmap", icon: Map },
  { key: "milestones", label: "Milestones", icon: Target },
  { key: "kpi", label: "KPIs", icon: BarChart3 },
  { key: "releases", label: "Releases", icon: Rocket },
  { key: "reports", label: "Reports", icon: FileText },
  { key: "messages", label: "Messages", icon: MessageSquare },
];

export const STARTUP_SIDEBAR_BY_PERSONA: Record<StartupPersona, StartupSidebarItem[]> = {
  founder: FOUNDER_SIDEBAR,
  product_manager: PM_SIDEBAR,
  developer: DEVELOPER_SIDEBAR,
  investor: INVESTOR_SIDEBAR,
};

export function getStartupSidebarForRole(role: WorkspaceRole | "tenant-admin") {
  return STARTUP_SIDEBAR_BY_PERSONA[getStartupPersona(role)];
}
