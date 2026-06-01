/**
 * Per-sector sidebar visibility by workspace role.
 * Keys must match `sidebar[].key` in the frontend sector registry.
 */
import { WORKSPACE_ROLES } from "./permissions.js";

const ALL = "*";

const SECTOR_VISIBILITY = {
  education: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: [
      "overview", "grades-groups", "students", "professors", "parents", "attendance",
      "exams", "requests", "calendar", "teacher-timetable", "announcements", "analytics", "documents",
    ],
    [WORKSPACE_ROLES.TEACHER]: [
      "overview", "timetable", "assignments", "exams", "students", "attendance",
      "requests", "announcements", "messages", "analytics", "documents",
    ],
    [WORKSPACE_ROLES.MEMBER]: [
      "overview", "courses", "assignments", "calendar", "messages",
    ],
    [WORKSPACE_ROLES.STUDENT]: [
      "overview", "timetable", "assignments", "exams", "grades",
      "attendance", "documents", "requests", "announcements",
      "messages", "notifications",
    ],
    [WORKSPACE_ROLES.VIEWER]: [
      "overview", "calendar", "assignments", "exams", "grades",
      "attendance", "announcements", "messages", "notifications",
    ],
  },

  architecture: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: [
      "overview", "projects", "plans", "tasks", "revisions", "site-progress",
      "calendar", "messages", "materials", "notifications", "clients", "analytics",
    ],
    [WORKSPACE_ROLES.MEMBER]: [
      "overview", "projects", "plans", "tasks", "revisions", "site-progress",
      "calendar", "messages", "materials", "notifications",
    ],
    [WORKSPACE_ROLES.VIEWER]: [
      "overview", "projects", "plans", "calendar", "messages", "revisions",
    ],
    [WORKSPACE_ROLES.STUDENT]: ["overview", "calendar", "messages"],
    [WORKSPACE_ROLES.TEACHER]: [
      "overview", "projects", "plans", "site-progress", "calendar", "messages", "notifications",
    ],
  },

  startup: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: [
      "overview", "roadmap", "projects", "team", "meetings", "funding",
      "kpi", "reports", "deployments", "analytics", "messages", "notifications",
    ],
    [WORKSPACE_ROLES.MEMBER]: [
      "overview", "tasks", "sprints", "bugs", "deployments", "specs", "docs", "daily-log",
      "messages", "notifications",
    ],
    [WORKSPACE_ROLES.VIEWER]: [
      "overview", "roadmap", "milestones", "kpi", "releases", "reports", "messages",
    ],
  },

  hr: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: [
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
    [WORKSPACE_ROLES.MEMBER]: [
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
    [WORKSPACE_ROLES.VIEWER]: [
      "overview",
      "attendance",
      "salary",
      "leaves",
      "requests",
      "documents",
    ],
  },

  custom: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: [
      "overview", "projects", "project-detail", "board", "tasks", "calendar",
      "team-activity", "member-calendars", "approvals", "team", "documents", "resources",
      "messages", "analytics", "notifications", "widgets", "settings",
    ],
    [WORKSPACE_ROLES.MEMBER]: [
      "overview", "my-tasks", "projects", "project-detail", "board", "my-calendar",
      "daily-log", "documents", "resources", "messages", "notifications",
    ],
    [WORKSPACE_ROLES.STUDENT]: ["overview", "my-tasks", "my-calendar", "messages"],
    [WORKSPACE_ROLES.VIEWER]: [
      "overview", "projects", "project-detail", "calendar", "documents", "resources", "messages",
    ],
    [WORKSPACE_ROLES.TEACHER]: [
      "overview", "my-tasks", "projects", "board", "my-calendar", "daily-log", "messages",
    ],
  },
};

/** Human-readable role title per sector (for API / UI). */
export const SECTOR_ROLE_LABELS = {
  education: {
    owner: "Academic director",
    admin: "Administration",
    manager: "Department head",
    teacher: "Teacher",
    member: "Staff / TA",
    student: "Student",
    viewer: "Parent / Observer",
  },
  architecture: {
    owner: "Principal",
    admin: "Office admin",
    manager: "Project manager",
    member: "Architect",
    student: "Intern",
    viewer: "Client",
  },
  startup: {
    owner: "Founder / CEO",
    admin: "Founder / CEO",
    manager: "Team leader",
    member: "Member",
    viewer: "Viewer",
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

/**
 * @param {string} sector
 * @param {string} workspaceRole
 * @returns {string[] | ["*"]}
 */
function resolveSector(sector) {
  if (sector === "engineering" || sector === "architecture" || sector === "design") return "custom";
  return sector;
}

export function getSectorDashboardVisibility(sector, workspaceRole) {
  const table = SECTOR_VISIBILITY[resolveSector(sector)];
  if (!table) return SECTOR_VISIBILITY.education[workspaceRole] ?? ["overview", "messages"];
  const vis = table[workspaceRole];
  if (vis === ALL || (Array.isArray(vis) && vis.includes("*"))) return [ALL];
  return vis ?? ["overview", "messages"];
}

/** Startup PM nav refresh only — must not remap education `calendar` / `timetable`. */
const STARTUP_DASHBOARD_VISIBILITY_ALIASES = {
  product: "projects",
  calendar: "meetings",
  releases: "deployments",
  milestones: "roadmap",
};

function mapStoredDashboardKeys(stored, sector, workspaceRole) {
  if (!stored?.length) return [];
  return stored.map((k) => {
    if (
      sector === "education" &&
      (workspaceRole === WORKSPACE_ROLES.STUDENT || workspaceRole === WORKSPACE_ROLES.TEACHER) &&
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

/**
 * Clamp stored visibility to what this sector role may see (fixes legacy ["*"] on dept head).
 */
export function normalizeDashboardVisibility(sector, workspaceRole, stored) {
  const canonical = getSectorDashboardVisibility(sector, workspaceRole);
  if (canonical.includes(ALL)) return canonical;
  if (!stored?.length || stored.includes(ALL)) return canonical;
  const allowed = new Set(canonical);
  const mapped = mapStoredDashboardKeys(stored, sector, workspaceRole);
  const filtered = [...new Set(mapped.filter((k) => allowed.has(k)))];
  const missingCount = canonical.filter((k) => !filtered.includes(k)).length;
  if (missingCount >= 3 || filtered.length < canonical.length * 0.55) {
    return canonical;
  }
  const result = filtered.length ? filtered : canonical;
  if (
    sector === "education" &&
    (workspaceRole === WORKSPACE_ROLES.STUDENT || workspaceRole === WORKSPACE_ROLES.TEACHER) &&
    !result.includes("timetable")
  ) {
    return ["timetable", ...result.filter((k) => k !== "timetable")];
  }
  return result.length ? result : canonical;
}

export function getSectorRoleLabel(sector, workspaceRole) {
  return SECTOR_ROLE_LABELS[resolveSector(sector)]?.[workspaceRole] ?? workspaceRole;
}
