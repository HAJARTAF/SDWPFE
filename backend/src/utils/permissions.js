/**
 * Permission catalogue.
 *
 * Permissions are short, namespaced strings of the form `resource:action`.
 * They are stored as arrays on `UserWorkspaceAccess.permissions` and checked
 * by middleware (`requirePermission`).
 *
 * Add a new permission here, give it a default set per role, and use it in
 * route guards — that's all that's required to introduce new capabilities.
 */
export const PERMISSIONS = Object.freeze({
  // Workspace lifecycle
  WORKSPACE_MANAGE: "workspace:manage",     // create/rename/delete sub-workspaces
  WORKSPACE_INVITE: "workspace:invite",     // add members

  // Tasks / kanban
  TASKS_READ: "tasks:read",
  TASKS_WRITE: "tasks:write",
  TASKS_DELETE: "tasks:delete",

  // Documents / assets
  DOCS_READ: "docs:read",
  DOCS_WRITE: "docs:write",
  DOCS_DELETE: "docs:delete",

  // Calendar
  CALENDAR_READ: "calendar:read",
  CALENDAR_WRITE: "calendar:write",

  // Messaging
  MESSAGES_READ: "messages:read",
  MESSAGES_SEND: "messages:send",

  // Analytics
  ANALYTICS_VIEW: "analytics:view",

  // Education-specific
  GRADES_READ: "grades:read",       // student: see own grades
  GRADES_MANAGE: "grades:manage",   // teacher/admin: enter & modify grades
  ATTENDANCE_MANAGE: "attendance:manage",

  // Collaborative roadmap
  ROADMAP_READ: "roadmap:read",
  ROADMAP_CONTRIBUTE: "roadmap:contribute",
  ROADMAP_WRITE: "roadmap:write",
  ROADMAP_MANAGE: "roadmap:manage",
});

export const ALL_PERMISSIONS = Object.freeze(Object.values(PERMISSIONS));

/**
 * Workspace-level roles. These are NOT the same as the platform-level
 * `User.role` (SuperAdmin/Admin/Manager/Contributor). A user can be a
 * platform Admin but only a `member` of a specific workspace, or vice versa.
 */
export const WORKSPACE_ROLES = Object.freeze({
  OWNER:   "owner",    // can do anything in this workspace
  ADMIN:   "admin",    // workspace admin
  MANAGER: "manager",  // team lead / dept head
  TEACHER: "teacher",  // education: instructor
  MEMBER:  "member",   // regular contributor / employee
  STUDENT: "student",  // education: enrolled student
  VIEWER:  "viewer",   // read-only
});

export const ALL_WORKSPACE_ROLES = Object.freeze(Object.values(WORKSPACE_ROLES));

/**
 * Default permission set for each workspace role.
 *
 * These are applied at the moment a UserWorkspaceAccess is created. Admins
 * can subsequently customise the permissions array per-user without changing
 * the role — that lets you, say, give a single student write access to docs.
 */
export const DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE = Object.freeze({
  [WORKSPACE_ROLES.OWNER]: [...ALL_PERMISSIONS],

  [WORKSPACE_ROLES.ADMIN]: [
    PERMISSIONS.WORKSPACE_MANAGE,
    PERMISSIONS.WORKSPACE_INVITE,
    PERMISSIONS.TASKS_READ, PERMISSIONS.TASKS_WRITE, PERMISSIONS.TASKS_DELETE,
    PERMISSIONS.DOCS_READ, PERMISSIONS.DOCS_WRITE, PERMISSIONS.DOCS_DELETE,
    PERMISSIONS.CALENDAR_READ, PERMISSIONS.CALENDAR_WRITE,
    PERMISSIONS.MESSAGES_READ, PERMISSIONS.MESSAGES_SEND,
    PERMISSIONS.ANALYTICS_VIEW,
    PERMISSIONS.GRADES_READ, PERMISSIONS.GRADES_MANAGE,
    PERMISSIONS.ATTENDANCE_MANAGE,
    PERMISSIONS.ROADMAP_READ,
    PERMISSIONS.ROADMAP_CONTRIBUTE,
    PERMISSIONS.ROADMAP_WRITE,
    PERMISSIONS.ROADMAP_MANAGE,
  ],

  [WORKSPACE_ROLES.MANAGER]: [
    PERMISSIONS.WORKSPACE_INVITE,
    PERMISSIONS.TASKS_READ, PERMISSIONS.TASKS_WRITE,
    PERMISSIONS.DOCS_READ, PERMISSIONS.DOCS_WRITE,
    PERMISSIONS.CALENDAR_READ, PERMISSIONS.CALENDAR_WRITE,
    PERMISSIONS.MESSAGES_READ, PERMISSIONS.MESSAGES_SEND,
    PERMISSIONS.ANALYTICS_VIEW,
    PERMISSIONS.ROADMAP_READ,
    PERMISSIONS.ROADMAP_CONTRIBUTE,
    PERMISSIONS.ROADMAP_WRITE,
    PERMISSIONS.ROADMAP_MANAGE,
  ],

  [WORKSPACE_ROLES.TEACHER]: [
    PERMISSIONS.TASKS_READ, PERMISSIONS.TASKS_WRITE,
    PERMISSIONS.DOCS_READ, PERMISSIONS.DOCS_WRITE,
    PERMISSIONS.CALENDAR_READ, PERMISSIONS.CALENDAR_WRITE,
    PERMISSIONS.MESSAGES_READ, PERMISSIONS.MESSAGES_SEND,
    PERMISSIONS.GRADES_READ, PERMISSIONS.GRADES_MANAGE,
    PERMISSIONS.ATTENDANCE_MANAGE,
  ],

  [WORKSPACE_ROLES.MEMBER]: [
    PERMISSIONS.TASKS_READ, PERMISSIONS.TASKS_WRITE,
    PERMISSIONS.DOCS_READ, PERMISSIONS.DOCS_WRITE,
    PERMISSIONS.CALENDAR_READ,
    PERMISSIONS.MESSAGES_READ, PERMISSIONS.MESSAGES_SEND,
    PERMISSIONS.ROADMAP_READ,
    PERMISSIONS.ROADMAP_CONTRIBUTE,
  ],

  [WORKSPACE_ROLES.STUDENT]: [
    PERMISSIONS.TASKS_READ,
    PERMISSIONS.DOCS_READ,
    PERMISSIONS.CALENDAR_READ,
    PERMISSIONS.MESSAGES_READ, PERMISSIONS.MESSAGES_SEND,
    PERMISSIONS.GRADES_READ,
  ],

  [WORKSPACE_ROLES.VIEWER]: [
    PERMISSIONS.TASKS_READ,
    PERMISSIONS.DOCS_READ,
    PERMISSIONS.CALENDAR_READ,
    PERMISSIONS.MESSAGES_READ,
    PERMISSIONS.ROADMAP_READ,
  ],
});

/**
 * Default dashboard modules visible per workspace role.
 *
 * The frontend reads `UserWorkspaceAccess.dashboardVisibility` to decide
 * which sidebar items to render. Same idea as permissions, but at the
 * UI-navigation level (a user with grades:read but no analytics:view
 * shouldn't see the Analytics tab at all).
 */
export const DEFAULT_VISIBILITY_BY_WORKSPACE_ROLE = Object.freeze({
  [WORKSPACE_ROLES.OWNER]:   ["overview", "tasks", "calendar", "documents", "team", "messages", "analytics", "settings"],
  [WORKSPACE_ROLES.ADMIN]:   ["overview", "tasks", "calendar", "documents", "team", "messages", "analytics", "settings"],
  [WORKSPACE_ROLES.MANAGER]: ["overview", "tasks", "calendar", "documents", "team", "messages", "analytics"],
  [WORKSPACE_ROLES.TEACHER]: ["overview", "students", "exams", "assignments", "calendar", "documents", "messages", "grades"],
  [WORKSPACE_ROLES.MEMBER]:  ["overview", "tasks", "calendar", "documents", "messages"],
  [WORKSPACE_ROLES.STUDENT]: ["overview", "courses", "assignments", "exams", "calendar", "grades", "messages"],
  [WORKSPACE_ROLES.VIEWER]:  ["overview", "calendar", "documents"],
});
