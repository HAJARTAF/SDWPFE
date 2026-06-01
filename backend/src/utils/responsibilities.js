/**
 * Responsibilities = what a user is accountable for in a workspace (distinct from permissions).
 * Stored as string keys on UserWorkspaceAccess.responsibilities.
 */
export const RESPONSIBILITIES = Object.freeze({
  MANAGE_WORKSPACE: "manage_workspace",
  MANAGE_MEMBERS: "manage_members",
  MANAGE_SCHEDULE: "manage_schedule",
  MANAGE_EXAMS: "manage_exams",
  MANAGE_ASSIGNMENTS: "manage_assignments",
  MANAGE_GRADES: "manage_grades",
  MANAGE_ATTENDANCE: "manage_attendance",
  MANAGE_PROJECTS: "manage_projects",
  MANAGE_SPRINTS: "manage_sprints",
  MANAGE_PAYROLL: "manage_payroll",
  MANAGE_RECRUITMENT: "manage_recruitment",
  MANAGE_DESIGNS: "manage_designs",
  MANAGE_CLIENTS: "manage_clients",
  MANAGE_BLUEPRINTS: "manage_blueprints",
  MANAGE_PRODUCT: "manage_product",
  CONTRIBUTE_TASKS: "contribute_tasks",
  VIEW_ANALYTICS: "view_analytics",
});

export const RESPONSIBILITY_META = Object.freeze({
  [RESPONSIBILITIES.MANAGE_WORKSPACE]: {
    name: "Workspace administration",
    description: "Configure workspace settings and structure",
    module: "workspace",
  },
  [RESPONSIBILITIES.MANAGE_MEMBERS]: {
    name: "Member management",
    description: "Invite and manage workspace members",
    module: "team",
  },
  [RESPONSIBILITIES.MANAGE_SCHEDULE]: {
    name: "Schedules & timetables",
    description: "Manage calendars and class schedules",
    module: "calendar",
  },
  [RESPONSIBILITIES.MANAGE_EXAMS]: {
    name: "Exams",
    description: "Create and manage examinations",
    module: "exams",
  },
  [RESPONSIBILITIES.MANAGE_ASSIGNMENTS]: {
    name: "Assignments",
    description: "Assign and review student work",
    module: "assignments",
  },
  [RESPONSIBILITIES.MANAGE_GRADES]: {
    name: "Grades",
    description: "Enter and publish grades",
    module: "grades",
  },
  [RESPONSIBILITIES.MANAGE_ATTENDANCE]: {
    name: "Attendance",
    description: "Track absences and attendance",
    module: "attendance",
  },
  [RESPONSIBILITIES.MANAGE_PROJECTS]: {
    name: "Projects",
    description: "Own delivery of engineering projects",
    module: "projects",
  },
  [RESPONSIBILITIES.MANAGE_SPRINTS]: {
    name: "Sprints",
    description: "Plan and run agile sprints",
    module: "sprint",
  },
  [RESPONSIBILITIES.MANAGE_PAYROLL]: {
    name: "Payroll",
    description: "Payroll and compensation workflows",
    module: "payroll",
  },
  [RESPONSIBILITIES.MANAGE_RECRUITMENT]: {
    name: "Recruitment",
    description: "Hiring pipeline and candidates",
    module: "hiring",
  },
  [RESPONSIBILITIES.MANAGE_DESIGNS]: {
    name: "Creative delivery",
    description: "Design assets and creative reviews",
    module: "content",
  },
  [RESPONSIBILITIES.MANAGE_CLIENTS]: {
    name: "Client accounts",
    description: "Client communication and validation",
    module: "clients",
  },
  [RESPONSIBILITIES.MANAGE_BLUEPRINTS]: {
    name: "Blueprints",
    description: "Technical plans and drawings",
    module: "blueprints",
  },
  [RESPONSIBILITIES.MANAGE_PRODUCT]: {
    name: "Product",
    description: "Product roadmap and specifications",
    module: "product",
  },
  [RESPONSIBILITIES.CONTRIBUTE_TASKS]: {
    name: "Task execution",
    description: "Complete assigned tasks",
    module: "tasks",
  },
  [RESPONSIBILITIES.VIEW_ANALYTICS]: {
    name: "Analytics",
    description: "View workspace performance metrics",
    module: "analytics",
  },
});

/** Default responsibilities per workspace role, per sector. */
const SECTOR_RESPONSIBILITIES = {
  education: {
    owner: Object.values(RESPONSIBILITIES),
    admin: Object.values(RESPONSIBILITIES),
    manager: [
      RESPONSIBILITIES.MANAGE_MEMBERS,
      RESPONSIBILITIES.MANAGE_SCHEDULE,
      RESPONSIBILITIES.MANAGE_EXAMS,
      RESPONSIBILITIES.MANAGE_ASSIGNMENTS,
      RESPONSIBILITIES.MANAGE_GRADES,
      RESPONSIBILITIES.MANAGE_ATTENDANCE,
      RESPONSIBILITIES.VIEW_ANALYTICS,
    ],
    teacher: [
      RESPONSIBILITIES.MANAGE_ASSIGNMENTS,
      RESPONSIBILITIES.MANAGE_EXAMS,
      RESPONSIBILITIES.MANAGE_GRADES,
      RESPONSIBILITIES.MANAGE_ATTENDANCE,
      RESPONSIBILITIES.MANAGE_SCHEDULE,
    ],
    member: [RESPONSIBILITIES.CONTRIBUTE_TASKS, RESPONSIBILITIES.MANAGE_ASSIGNMENTS],
    student: [RESPONSIBILITIES.CONTRIBUTE_TASKS],
    viewer: [],
  },
  architecture: {
    owner: Object.values(RESPONSIBILITIES),
    admin: Object.values(RESPONSIBILITIES),
    manager: [
      RESPONSIBILITIES.MANAGE_BLUEPRINTS,
      RESPONSIBILITIES.MANAGE_CLIENTS,
      RESPONSIBILITIES.MANAGE_PROJECTS,
      RESPONSIBILITIES.VIEW_ANALYTICS,
    ],
    member: [RESPONSIBILITIES.MANAGE_BLUEPRINTS, RESPONSIBILITIES.CONTRIBUTE_TASKS],
    student: [RESPONSIBILITIES.CONTRIBUTE_TASKS],
    viewer: [RESPONSIBILITIES.MANAGE_CLIENTS],
  },
  startup: {
    owner: Object.values(RESPONSIBILITIES),
    admin: Object.values(RESPONSIBILITIES),
    manager: [
      RESPONSIBILITIES.MANAGE_PRODUCT,
      RESPONSIBILITIES.MANAGE_SPRINTS,
      RESPONSIBILITIES.MANAGE_MEMBERS,
      RESPONSIBILITIES.VIEW_ANALYTICS,
    ],
    member: [RESPONSIBILITIES.MANAGE_PRODUCT, RESPONSIBILITIES.CONTRIBUTE_TASKS],
    viewer: [RESPONSIBILITIES.VIEW_ANALYTICS],
  },
  hr: {
    owner: Object.values(RESPONSIBILITIES),
    admin: Object.values(RESPONSIBILITIES),
    manager: [
      RESPONSIBILITIES.MANAGE_MEMBERS,
      RESPONSIBILITIES.MANAGE_RECRUITMENT,
      RESPONSIBILITIES.MANAGE_PAYROLL,
      RESPONSIBILITIES.MANAGE_PROJECTS,
      RESPONSIBILITIES.VIEW_ANALYTICS,
    ],
    member: [
      RESPONSIBILITIES.MANAGE_RECRUITMENT,
      RESPONSIBILITIES.MANAGE_PAYROLL,
      RESPONSIBILITIES.CONTRIBUTE_TASKS,
    ],
    viewer: [RESPONSIBILITIES.VIEW_ANALYTICS],
  },
  custom: {
    owner: Object.values(RESPONSIBILITIES),
    admin: Object.values(RESPONSIBILITIES),
    manager: [
      RESPONSIBILITIES.MANAGE_PROJECTS,
      RESPONSIBILITIES.MANAGE_MEMBERS,
      RESPONSIBILITIES.VIEW_ANALYTICS,
    ],
    member: [RESPONSIBILITIES.CONTRIBUTE_TASKS, RESPONSIBILITIES.MANAGE_PROJECTS],
    student: [RESPONSIBILITIES.CONTRIBUTE_TASKS],
    viewer: [RESPONSIBILITIES.VIEW_ANALYTICS],
  },
};

export function getDefaultResponsibilities(sector, workspaceRole) {
  const resolved =
    sector === "engineering" || sector === "architecture" || sector === "design"
      ? "custom"
      : sector;
  const table = SECTOR_RESPONSIBILITIES[resolved] ?? SECTOR_RESPONSIBILITIES.education;
  return table[workspaceRole] ?? [RESPONSIBILITIES.CONTRIBUTE_TASKS];
}
