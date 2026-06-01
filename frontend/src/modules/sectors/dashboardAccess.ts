/**
 * Per-sector sidebar visibility by workspace role (mirrors backend sectorDashboard.js).
 */
import type { SectorId } from "./types";
import type { WorkspaceRole } from "@/lib/api";
import type { SidebarItem } from "./types";

const ALL = "*";

type VisMap = Partial<Record<WorkspaceRole, string[] | typeof ALL>>;

const SECTOR_VISIBILITY: Record<SectorId, VisMap> = {
  education: {
    owner: ALL,
    admin: ALL,
    manager: [
      "overview",
      "grades-groups",
      "students",
      "professors",
      "parents",
      "attendance",
      "exams",
      "grades",
      "grade-validation",
      "requests",
      "calendar",
      "teacher-timetable",
      "announcements",
      "analytics",
      "documents",
    ],
    teacher: [
      "overview",
      "timetable",
      "assignments",
      "exams",
      "students",
      "attendance",
      "requests",
      "announcements",
      "messages",
      "analytics",
      "documents",
    ],
    member: ["overview", "courses", "assignments", "calendar", "messages"],
    student: [
      "overview",
      "timetable",
      "assignments",
      "exams",
      "grades",
      "attendance",
      "documents",
      "requests",
      "announcements",
      "messages",
      "notifications",
    ],
    viewer: [
      "overview",
      "calendar",
      "assignments",
      "exams",
      "grades",
      "attendance",
      "announcements",
      "messages",
      "notifications",
    ],
  },
  design: {
    owner: ALL,
    admin: ALL,
    manager: [
      "overview",
      "projects",
      "board",
      "calendar-review",
      "workflow",
      "tasks",
      "clients",
      "analytics",
      "notifications",
      "messages",
      "deliverables",
      "approval-center",
    ],
    member: [
      "overview",
      "design-tasks",
      "upload-center",
      "feedback",
      "daily-workflow",
      "workflow",
      "calendar",
      "notifications",
      "approvals",
      "assets",
      "revisions",
      "project-workspace",
      "messages",
      "uploads",
    ],
    teacher: [
      "overview",
      "daily-workflow",
      "content-calendar",
      "scheduled-posts",
      "campaigns",
      "creative-requests",
      "assets",
      "messages",
      "analytics",
      "budget-spending",
      "notifications",
    ],
    student: [
      "overview",
      "campaigns",
      "content-calendar",
      "creative-requests",
      "analytics",
      "budget",
      "reports",
      "approvals",
      "marketing-plan",
      "daily-workflow",
      "resources",
      "notifications",
      "messages",
      "calendar-events",
      "team-coordination",
      "creative-branding",
    ],
    viewer: [
      "overview",
      "project-progress",
      "deliverables",
      "timeline",
      "calendar",
      "messages",
      "feedback-requests",
      "downloads",
      "notifications",
      "files",
    ],
  },
  startup: {
    owner: ALL,
    admin: ALL,
    manager: [
      "overview",
      "roadmap",
      "projects",
      "team",
      "meetings",
      "funding",
      "kpi",
      "reports",
      "deployments",
      "analytics",
      "messages",
      "notifications",
    ],
    member: [
      "overview",
      "tasks",
      "sprints",
      "bugs",
      "deployments",
      "specs",
      "docs",
      "daily-log",
      "messages",
      "notifications",
    ],
    viewer: [
      "overview",
      "roadmap",
      "milestones",
      "kpi",
      "releases",
      "reports",
      "messages",
    ],
  },
  hr: {
    owner: ALL,
    admin: ALL,
    manager: [
      "overview",
      "employees",
      "team",
      "attendance",
      "payroll",
      "leaves",
      "recruitment",
      "documents",
      "evaluations",
      "requests",
      "meetings",
      "calendar",
      "analytics",
      "notifications",
      "settings",
    ],
    member: [
      "overview",
      "attendance",
      "salary",
      "payroll",
      "leaves",
      "requests",
      "documents",
      "tasks",
      "notifications",
      "profile",
    ],
    viewer: ["overview", "attendance", "salary", "leaves", "requests", "documents"],
    teacher: ["overview", "attendance", "leaves", "documents"],
    student: ["overview", "attendance", "leaves"],
  },
  custom: {
    owner: ALL,
    admin: ALL,
    manager: [
      "overview",
      "projects",
      "project-detail",
      "board",
      "tasks",
      "calendar",
      "team-activity",
      "member-calendars",
      "approvals",
      "team",
      "documents",
      "resources",
      "messages",
      "analytics",
      "notifications",
      "widgets",
      "settings",
    ],
    member: [
      "overview",
      "my-tasks",
      "projects",
      "project-detail",
      "board",
      "my-calendar",
      "daily-log",
      "documents",
      "resources",
      "messages",
      "notifications",
    ],
    viewer: ["overview", "projects", "project-detail", "calendar", "documents", "resources", "messages"],
    teacher: ["overview", "my-tasks", "projects", "board", "my-calendar", "daily-log", "messages"],
    student: ["overview", "my-tasks", "my-calendar", "messages"],
  },
};

export const SECTOR_ROLE_LABELS: Record<SectorId, Partial<Record<WorkspaceRole, string>>> = {
  education: {
    owner: "Academic director",
    admin: "Administration",
    manager: "Department head",
    teacher: "Teacher",
    member: "Staff / TA",
    student: "Student",
    viewer: "Parent / Observer",
  },
  design: {
    owner: "Administrator",
    admin: "Administrator",
    manager: "Project Manager",
    member: "Graphic Designer",
    teacher: "Social Media Manager",
    student: "Marketing Manager",
    viewer: "Client",
  },
  startup: {
    owner: "Founder / CEO",
    admin: "Founder / CEO",
    manager: "Product Manager",
    member: "Developer / Tech Lead",
    viewer: "Investor / Client Viewer",
  },
  hr: {
    owner: "Head of People",
    admin: "People ops admin",
    manager: "HR Manager",
    member: "Employee",
    viewer: "Stakeholder",
  },
  custom: {
    owner: "Workspace owner",
    admin: "Admin",
    manager: "Team leader",
    member: "Member",
    viewer: "Viewer",
  },
};

export const SECTOR_OVERVIEW_BY_ROLE: Partial<
  Record<SectorId, Partial<Record<WorkspaceRole, { title: string; subtitle: string }>>>
> = {
  education: {
    student: {
      title: "Student hub",
      subtitle: "Courses, assignments, exams, and messaging with your teachers.",
    },
    teacher: {
      title: "Teaching hub",
      subtitle: "Classes, assignments, exams, attendance, and workspace-scoped messaging.",
    },
    viewer: {
      title: "Parent portal",
      subtitle: "Monitor your child's progress, attendance, and communicate with teachers.",
    },
    owner: {
      title: "Administration hub",
      subtitle: "Grades, groups, people, schedules, analytics, and school-wide messaging.",
    },
    admin: {
      title: "Administration hub",
      subtitle: "Manage the full educational structure, performance, and communications.",
    },
    manager: {
      title: "Department administration",
      subtitle: "Oversee grades, groups, attendance, exams, and academic operations.",
    },
  },
  design: {
    owner: {
      title: "Enterprise command",
      subtitle: "Full agency control — projects, teams, analytics, and role previews.",
    },
    admin: {
      title: "Enterprise command",
      subtitle: "Full agency control — projects, teams, analytics, and role previews.",
    },
    manager: {
      title: "Project management",
      subtitle: "Kanban, deadlines, team workflow, and client requests.",
    },
    member: {
      title: "Design studio",
      subtitle: "Assigned design tasks, assets, revisions, and feedback.",
    },
    teacher: {
      title: "Social media",
      subtitle: "Content calendar, scheduled posts, and campaign performance.",
    },
    student: {
      title: "Marketing",
      subtitle: "Campaigns, budget, KPIs, and client insights.",
    },
    viewer: {
      title: "Client portal",
      subtitle: "Track deliverables, approve work, and message your team.",
    },
  },
  custom: {
    member: {
      title: "Member hub",
      subtitle: "My tasks, daily logs, calendar, files, and resources — synced to MongoDB.",
    },
    manager: {
      title: "Team leader hub",
      subtitle: "Supervise projects, approvals, member calendars, and team activity in real time.",
    },
    viewer: {
      title: "Viewer",
      subtitle: "Read-only access to projects, files, resources, and messaging.",
    },
  },
  hr: {
    manager: {
      title: "People ops hub",
      subtitle: "Employees, hiring pipeline, and policy workflows.",
    },
    member: {
      title: "HR operations",
      subtitle: "Tasks, documents, and day-to-day HR execution.",
    },
    viewer: {
      title: "HR overview",
      subtitle: "Read-only visibility into HR initiatives and activity.",
    },
  },
  startup: {
    owner: {
      title: "Founder command center",
      subtitle: "Roadmap, funding, team presence, and company health.",
    },
    admin: {
      title: "Founder command center",
      subtitle: "Roadmap, funding, team presence, and company health.",
    },
    manager: {
      title: "Team leader command center",
      subtitle: "Roadmap, projects, team, funding, KPIs, deployments, and company health.",
    },
    member: {
      title: "Member hub",
      subtitle: "Tasks, sprint board, bugs, deployments, specs, docs, and daily logs.",
    },
    viewer: {
      title: "Viewer",
      subtitle: "Read-only progress — roadmap, KPIs, milestones, and reports.",
    },
  },
};

/** Legacy DB values map to Custom Workspace. */
function resolveSectorId(sector: SectorId | string): SectorId {
  if (sector === "engineering" || sector === "architecture" || sector === "design") return "custom";
  return sector as SectorId;
}

export function getRoleLabel(sector: SectorId, role: WorkspaceRole): string {
  return SECTOR_ROLE_LABELS[resolveSectorId(sector)]?.[role] ?? role;
}

function getSectorAllowedKeys(
  sector: SectorId,
  role: WorkspaceRole | "tenant-admin",
): Set<string> | "all" {
  if (role === "tenant-admin") return "all";
  const table = SECTOR_VISIBILITY[resolveSectorId(sector)] ?? SECTOR_VISIBILITY.education;
  const vis = table[role];
  if (vis === ALL || (Array.isArray(vis) && vis.includes("*"))) return "all";
  return new Set(vis ?? ["overview", "messages"]);
}

/** Startup PM nav refresh only — must not remap education `calendar` / `timetable`. */
const STARTUP_DASHBOARD_VISIBILITY_ALIASES: Record<string, string> = {
  product: "projects",
  calendar: "meetings",
  releases: "deployments",
  milestones: "roadmap",
};

function mapStoredDashboardKeys(
  stored: string[],
  sector?: SectorId,
  role?: WorkspaceRole | "tenant-admin",
) {
  return stored.map((k) => {
    if (
      sector === "education" &&
      (role === "student" || role === "teacher") &&
      k === "calendar"
    ) {
      return "timetable";
    }
    if (sector === "startup") {
      return STARTUP_DASHBOARD_VISIBILITY_ALIASES[k] ?? k;
    }
    return k;
  });
}

/** Sector role caps sidebar keys — stored visibility cannot add items (e.g. assignments for dept head). */
function resolveAllowedKeys(
  sector: SectorId,
  role: WorkspaceRole | "tenant-admin",
  customVisibility?: string[] | null,
): Set<string> | "all" {
  const sectorAllowed = getSectorAllowedKeys(sector, role);
  if (sectorAllowed === "all") {
    if (customVisibility?.includes("*")) return "all";
    if (customVisibility?.length) {
      return new Set(mapStoredDashboardKeys(customVisibility, sector, role));
    }
    return "all";
  }
  if (!customVisibility?.length || customVisibility.includes("*")) {
    return sectorAllowed;
  }
  const mapped = [...new Set(mapStoredDashboardKeys(customVisibility, sector, role))];
  const filtered = mapped.filter((k) => sectorAllowed.has(k));
  if (sectorAllowed !== "all" && sectorAllowed instanceof Set) {
    const canonical = [...sectorAllowed];
    const missingCount = canonical.filter((k) => !filtered.includes(k)).length;
    if (missingCount >= 3 || filtered.length < canonical.length * 0.55) {
      return sectorAllowed;
    }
  }
  const result = filtered.length ? new Set(filtered) : new Set(sectorAllowed);
  if (sector === "education" && (role === "student" || role === "teacher")) {
    result.add("timetable");
  }
  return result;
}

export function filterSidebarForAccess(
  sidebar: SidebarItem[],
  opts: {
    sectorId: SectorId;
    workspaceRole: WorkspaceRole | "tenant-admin";
    dashboardVisibility?: string[] | null;
    enabledModules?: string[] | null;
  },
): SidebarItem[] {
  const allowed = resolveAllowedKeys(opts.sectorId, opts.workspaceRole, opts.dashboardVisibility);

  return sidebar.filter((item) => {
    if (
      opts.sectorId === "education" &&
      item.key === "parents" &&
      opts.workspaceRole !== "manager"
    ) {
      return false;
    }
    if (opts.sectorId === "education" && item.key === "family") {
      return false;
    }
    if (allowed !== "all" && !allowed.has(item.key)) return false;
    if (opts.enabledModules?.length && !opts.enabledModules.includes(item.key)) {
      return false;
    }
    return true;
  });
}

export function canAccessView(
  viewKey: string,
  opts: Parameters<typeof filterSidebarForAccess>[1],
): boolean {
  if (opts.sectorId === "education" && viewKey === "family") {
    return false;
  }
  if (opts.sectorId === "education" && viewKey === "parents" && opts.workspaceRole !== "manager") {
    return false;
  }
  if (viewKey === "settings") {
    return ["owner", "admin", "manager", "tenant-admin"].includes(opts.workspaceRole);
  }
  const allowed = resolveAllowedKeys(opts.sectorId, opts.workspaceRole, opts.dashboardVisibility);
  if (allowed === "all") return true;
  return allowed.has(viewKey);
}

export function getDefaultViewKey(
  sidebar: SidebarItem[],
  opts: Parameters<typeof filterSidebarForAccess>[1],
): string {
  const filtered = filterSidebarForAccess(sidebar, opts);
  return filtered[0]?.key ?? "overview";
}

/** Visibility keys to send when inviting (matches backend). */
export function getInviteDashboardVisibility(sector: SectorId, role: WorkspaceRole): string[] {
  const table = SECTOR_VISIBILITY[sector] ?? SECTOR_VISIBILITY.education;
  const vis = table[role];
  if (vis === ALL) return ["*"];
  return vis ?? ["overview", "messages"];
}
