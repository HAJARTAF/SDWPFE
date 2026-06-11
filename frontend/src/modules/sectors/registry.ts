import {
  GraduationCap,
  Rocket,
  Layers,
  LayoutDashboard,
  FolderKanban,
  Calendar as CalendarIcon,
  BarChart3,
  Sparkles,
  Image as ImageIcon,
  MessageSquare,
  CalendarClock,
  FileText,
  BookOpen,
  Megaphone,
  ClipboardList,
  LineChart,
  Coins,
  Target,
  CheckCircle2,
  Briefcase,
  Hammer,
  Wallet,
  Zap,
  Award,
  Bell,
  ClipboardCheck,
  FolderOpen,
  School,
  UserRound,
  ClipboardPen,
  Users,
  Map,
} from "lucide-react";
import type { SectorConfig, SectorId } from "./types";
import { EMPTY_SECTOR_WIDGETS } from "./emptySectorContent";

const education: SectorConfig = {
  id: "education",
  name: "Education",
  tagline: "Cohorts, courses, and student progress.",
  icon: GraduationCap,
  theme: {
    primary: "oklch(0.62 0.16 255)",
    primaryFg: "oklch(0.98 0.01 255)",
    accent: "oklch(0.72 0.18 60)",
    glow: "oklch(0.62 0.16 255 / 0.15)",
  },
  sidebar: [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "timetable", label: "Timetable", icon: CalendarClock },
    { key: "grades-groups", label: "Grades & Groups", icon: School },
    { key: "courses", label: "Courses", icon: BookOpen },
    { key: "professors", label: "Professors", icon: Users },
    { key: "students", label: "Students", icon: GraduationCap },
    { key: "exams", label: "Exams", icon: ClipboardList },
    { key: "grade-validation", label: "Validate grades", icon: ClipboardCheck },
    { key: "grades", label: "Grades", icon: Award },
    { key: "assignments", label: "Assignments", icon: FileText },
    { key: "calendar", label: "Class timetables", icon: CalendarIcon },
    { key: "teacher-timetable", label: "Professor timetables", icon: CalendarIcon },
    { key: "attendance", label: "Attendance", icon: ClipboardCheck },
    { key: "requests", label: "Requests", icon: ClipboardPen },
    { key: "documents", label: "Documents", icon: FolderOpen },
    { key: "parents", label: "Parents", icon: UserRound },
    { key: "announcements", label: "Announcements", icon: Megaphone },
    { key: "messages", label: "Messaging", icon: MessageSquare },
    { key: "notifications", label: "Notifications", icon: Bell },
    { key: "analytics", label: "Analytics", icon: BarChart3 },
  ],
  ...EMPTY_SECTOR_WIDGETS,
};

const startup: SectorConfig = {
  id: "startup",
  name: "Startup / Tech",
  tagline: "Roadmap, growth, and runway.",
  icon: Rocket,
  theme: {
    primary: "oklch(0.78 0.20 145)",
    primaryFg: "oklch(0.15 0.02 145)",
    accent: "oklch(0.72 0.20 300)",
    glow: "oklch(0.78 0.20 145 / 0.22)",
  },
  sidebar: [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "messages", label: "Messages", icon: MessageSquare },
  ],
  ...EMPTY_SECTOR_WIDGETS,
};

const hr: SectorConfig = {
  id: "hr",
  name: "HR",
  tagline: "People ops, hiring, and policies.",
  icon: Briefcase,
  theme: {
    primary: "oklch(0.70 0.16 35)",
    primaryFg: "oklch(0.98 0.01 35)",
    accent: "oklch(0.72 0.16 250)",
    glow: "oklch(0.70 0.16 35 / 0.16)",
  },
  // Navigation is role-aware via hrRoles.ts (HR manager vs employee).
  sidebar: [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "employees", label: "Employees", icon: Users },
    { key: "attendance", label: "Attendance", icon: CalendarClock },
  ],
  ...EMPTY_SECTOR_WIDGETS,
};

const custom: SectorConfig = {
  id: "custom",
  name: "Custom Workspace",
  tagline: "A flexible workspace you shape for your team.",
  icon: Layers,
  theme: {
    primary: "oklch(0.55 0.12 280)",
    primaryFg: "oklch(0.98 0.01 280)",
    accent: "oklch(0.68 0.14 300)",
    glow: "oklch(0.55 0.12 280 / 0.15)",
  },
  sidebar: [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "roadmap", label: "Roadmap", icon: Map },
    { key: "projects", label: "Projects", icon: FolderKanban },
    { key: "board", label: "Kanban", icon: ClipboardList },
    { key: "tasks", label: "Tasks", icon: CheckCircle2 },
    { key: "calendar", label: "Calendar", icon: CalendarIcon },
    { key: "team", label: "Team", icon: Users },
    { key: "documents", label: "Files", icon: FolderOpen },
    { key: "messages", label: "Messaging", icon: MessageSquare },
    { key: "analytics", label: "Analytics", icon: BarChart3 },
    { key: "notifications", label: "Notifications", icon: Bell },
    { key: "widgets", label: "My Dashboard", icon: Sparkles },
  ],
  ...EMPTY_SECTOR_WIDGETS,
};

export const SECTOR_REGISTRY: Record<SectorId, SectorConfig> = {
  education,
  startup,
  hr,
  custom,
};

export const SECTOR_LIST: SectorConfig[] = [education, startup, hr, custom];

/** Unknown or retired tenant sectors map to Custom Workspace. */
export function normalizeSectorId(id: string): SectorId {
  if ((SECTOR_REGISTRY as Record<string, SectorConfig>)[id]) return id as SectorId;
  return "custom";
}

export function resolveSectorId(id: string): SectorId | undefined {
  return SECTOR_REGISTRY[normalizeSectorId(id)]?.id;
}

export function getSectorConfig(id: string): SectorConfig | undefined {
  return SECTOR_REGISTRY[normalizeSectorId(id)];
}
