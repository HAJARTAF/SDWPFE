import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Users,
  Clock,
  Wallet,
  CalendarOff,
  UserPlus,
  FolderOpen,
  Star,
  Inbox,
  Calendar,
  BarChart3,
  Bell,
  Settings,
  User,
  ListTodo,
} from "lucide-react";
import type { WorkspaceRole } from "@/lib/api";

export type HrPersona = "hr_manager" | "employee";

export type HrSidebarItem = { key: string; label: string; icon: LucideIcon };

export function getHrPersona(role: WorkspaceRole | "tenant-admin"): HrPersona {
  switch (role) {
    case "owner":
    case "admin":
    case "manager":
    case "tenant-admin":
      return "hr_manager";
    case "member":
    case "viewer":
    default:
      return "employee";
  }
}

const MANAGER_SIDEBAR: HrSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "employees", label: "Employees", icon: Users },
  { key: "attendance", label: "Attendance", icon: Clock },
  { key: "payroll", label: "Payroll", icon: Wallet },
  { key: "leaves", label: "Leaves", icon: CalendarOff },
  { key: "recruitment", label: "Recruitment", icon: UserPlus },
  { key: "documents", label: "Documents", icon: FolderOpen },
  { key: "evaluations", label: "Evaluations", icon: Star },
  { key: "requests", label: "Requests", icon: Inbox },
  { key: "meetings", label: "Meetings", icon: Calendar },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "settings", label: "Settings", icon: Settings },
];

const EMPLOYEE_SIDEBAR: HrSidebarItem[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "attendance", label: "Attendance", icon: Clock },
  { key: "salary", label: "Salary", icon: Wallet },
  { key: "leaves", label: "Leaves", icon: CalendarOff },
  { key: "requests", label: "Requests", icon: Inbox },
  { key: "documents", label: "Documents", icon: FolderOpen },
  { key: "tasks", label: "Tasks", icon: ListTodo },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "profile", label: "Profile", icon: User },
];

export function getHrSidebarForRole(role: WorkspaceRole | "tenant-admin"): HrSidebarItem[] {
  return getHrPersona(role) === "hr_manager" ? MANAGER_SIDEBAR : EMPLOYEE_SIDEBAR;
}
