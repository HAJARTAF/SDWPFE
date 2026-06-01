/**
 * Permission catalog metadata (resource:action strings live in permissions.js).
 * Used for admin UI and API documentation — not stored per row in DB.
 */
import { PERMISSIONS } from "./permissions.js";

export const PERMISSION_CATALOG = Object.freeze([
  { name: PERMISSIONS.WORKSPACE_MANAGE, module: "workspace", actions: ["create", "update", "archive"] },
  { name: PERMISSIONS.WORKSPACE_INVITE, module: "workspace", actions: ["invite"] },
  { name: PERMISSIONS.TASKS_READ, module: "tasks", actions: ["read"] },
  { name: PERMISSIONS.TASKS_WRITE, module: "tasks", actions: ["create", "update"] },
  { name: PERMISSIONS.TASKS_DELETE, module: "tasks", actions: ["delete"] },
  { name: PERMISSIONS.DOCS_READ, module: "documents", actions: ["read"] },
  { name: PERMISSIONS.DOCS_WRITE, module: "documents", actions: ["create", "update"] },
  { name: PERMISSIONS.DOCS_DELETE, module: "documents", actions: ["delete"] },
  { name: PERMISSIONS.CALENDAR_READ, module: "calendar", actions: ["read"] },
  { name: PERMISSIONS.CALENDAR_WRITE, module: "calendar", actions: ["create", "update"] },
  { name: PERMISSIONS.MESSAGES_READ, module: "messages", actions: ["read"] },
  { name: PERMISSIONS.MESSAGES_SEND, module: "messages", actions: ["send"] },
  { name: PERMISSIONS.ANALYTICS_VIEW, module: "analytics", actions: ["view"] },
  { name: PERMISSIONS.GRADES_READ, module: "grades", actions: ["read"] },
  { name: PERMISSIONS.GRADES_MANAGE, module: "grades", actions: ["manage"] },
  { name: PERMISSIONS.ATTENDANCE_MANAGE, module: "attendance", actions: ["manage"] },
]);
