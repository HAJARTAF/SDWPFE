import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  FolderKanban,
  ShieldCheck,
  BarChart3,
  Calendar,
  MessageSquare,
  Briefcase,
  FolderOpen,
  ClipboardList,
  Kanban,
  CheckCircle2,
  Image,
  Upload,
  GitBranch,
  CalendarClock,
  Megaphone,
  LineChart,
  FileText,
  PieChart,
  Package,
  Clock,
  Palette,
  Bell,
  Target,
  Eye,
  Users,
} from "lucide-react";
import type { WorkspaceRole } from "@/lib/api";

/** Enterprise design workspace personas (kept on legacy keys for compatibility). */
export type DesignPersona =
  | "project_manager"
  | "marketing_manager"
  | "graphic_designer"
  | "client";

export type DesignSidebarItem = { key: string; label: string; icon: LucideIcon };

export function getDesignPersona(role: WorkspaceRole | "tenant-admin"): DesignPersona {
  switch (role) {
    case "owner":
    case "admin":
    case "tenant-admin":
    case "manager":
      return "project_manager";
    case "teacher":
      return "marketing_manager";
    case "student":
    case "member":
      return "graphic_designer";
    case "viewer":
      return "client";
    default:
      return "graphic_designer";
  }
}

const PM_SIDEBAR: DesignSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "projects", label: "Projects", icon: FolderKanban },
  { key: "team-activity", label: "Team Activity", icon: Users },
  { key: "calendar-review", label: "Calendar", icon: CalendarClock },
  { key: "approval-center", label: "Approval Center", icon: ShieldCheck },
  { key: "clients", label: "Clients", icon: Briefcase },
  { key: "workflow", label: "Workflow", icon: ClipboardList },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "discussions", label: "Discussions", icon: MessageSquare },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "board", label: "Kanban", icon: Kanban },
  { key: "tasks", label: "Tasks", icon: CheckCircle2 },
  { key: "deliverables", label: "Files", icon: FolderOpen },
  { key: "messages", label: "Messages", icon: MessageSquare },
];

const MARKETING_SIDEBAR: DesignSidebarItem[] = [
  { key: "overview", label: "Dashboard", icon: LayoutDashboard },
  { key: "campaigns", label: "Campaigns", icon: Megaphone },
  { key: "content-calendar", label: "Content Calendar", icon: Calendar },
  { key: "creative-requests", label: "Creative Requests", icon: Palette },
  { key: "analytics", label: "Analytics", icon: LineChart },
  { key: "budget", label: "Budget", icon: PieChart },
  { key: "reports", label: "Reports", icon: FileText },
  { key: "approvals", label: "Approvals", icon: ShieldCheck },
  { key: "marketing-plan", label: "Strategy", icon: Target },
  { key: "daily-workflow", label: "Workflow", icon: ClipboardList },
  { key: "resources", label: "Assets", icon: Image },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "messages", label: "Messages", icon: MessageSquare },
];

const DESIGNER_SIDEBAR: DesignSidebarItem[] = [
  { key: "overview", label: "My Work", icon: LayoutDashboard },
  { key: "design-tasks", label: "Tasks", icon: CheckCircle2 },
  { key: "upload-center", label: "Upload Center", icon: Upload },
  { key: "feedback", label: "Feedback", icon: GitBranch },
  { key: "daily-workflow", label: "Workflow", icon: ClipboardList },
  { key: "calendar", label: "Calendar", icon: CalendarClock },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "approvals", label: "Approvals", icon: ShieldCheck },
  { key: "assets", label: "Assets", icon: Image },
  { key: "project-workspace", label: "Projects", icon: FolderKanban },
  { key: "messages", label: "Messages", icon: MessageSquare },
];

const CLIENT_SIDEBAR: DesignSidebarItem[] = [
  { key: "overview", label: "Dashboard", icon: LayoutDashboard },
  { key: "project-progress", label: "Project Progress", icon: FolderKanban },
  { key: "deliverables", label: "Deliverables", icon: Package },
  { key: "timeline", label: "Timeline", icon: Clock },
  { key: "calendar", label: "Calendar", icon: CalendarClock },
  { key: "messages", label: "Messages", icon: MessageSquare },
  { key: "feedback-requests", label: "Feedback", icon: ShieldCheck },
  { key: "downloads", label: "Downloads", icon: FolderOpen },
  { key: "notifications", label: "Notifications", icon: Bell },
];

export const DESIGN_SIDEBAR_BY_PERSONA: Record<DesignPersona, DesignSidebarItem[]> = {
  project_manager: PM_SIDEBAR,
  marketing_manager: MARKETING_SIDEBAR,
  graphic_designer: DESIGNER_SIDEBAR,
  client: CLIENT_SIDEBAR,
};

export const DESIGN_PERSONA_LABELS: Record<DesignPersona, string> = {
  project_manager: "Team Leader",
  marketing_manager: "Marketing Manager",
  graphic_designer: "Creative Manager",
  client: "Client",
};

export const DESIGN_PREVIEW_ROLES: Array<{
  role: WorkspaceRole;
  persona: DesignPersona;
  label: string;
}> = [
  { role: "manager", persona: "project_manager", label: "Team Leader" },
  { role: "member", persona: "graphic_designer", label: "Creative Manager" },
  { role: "student", persona: "marketing_manager", label: "Marketing Manager" },
  { role: "viewer", persona: "client", label: "Client" },
];

export function getDesignSidebarForRole(role: WorkspaceRole | "tenant-admin"): DesignSidebarItem[] {
  return DESIGN_SIDEBAR_BY_PERSONA[getDesignPersona(role)];
}
