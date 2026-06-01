import { ApiError } from "../utils/ApiError.js";
import {
  createArchitectureProject,
  listArchitectureProjects,
  getArchitectureProjectDetail,
  updateArchitectureProject,
  deleteArchitectureProject,
  assignProjectUsers,
  createProjectTask,
  createProjectDocument,
  createProjectCalendarEvent,
  getProjectEngineStatus,
  getProjectCalendar as fetchProjectCalendar,
} from "../services/architectureProjectEngineService.js";

function assertArchitectureTenant(req) {
  const sector = req.tenant?.sector ?? req.effectiveAccess?.scope?.sector;
  if (sector !== "architecture") {
    throw ApiError.forbidden("Architecture workspace requires an Architecture sector tenant");
  }
}

function workspaceRole(req) {
  return req.effectiveAccess?.workspaceRole ?? req.workspaceAccess?.workspaceRole ?? "member";
}

/** GET /architecture/projects/engine/status */
export async function getEngineStatus(req, res) {
  assertArchitectureTenant(req);
  const status = await getProjectEngineStatus(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    workspaceRole(req)
  );
  return res.json({ engine: status });
}

/** POST /architecture/projects */
export async function postProject(req, res) {
  assertArchitectureTenant(req);
  const detail = await createArchitectureProject({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    userId: req.user._id,
    workspaceRole: workspaceRole(req),
    body: req.body,
  });
  return res.status(201).json(detail);
}

/** GET /architecture/projects */
export async function listProjects(req, res) {
  assertArchitectureTenant(req);
  const projects = await listArchitectureProjects(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    workspaceRole(req)
  );
  return res.json({ projects });
}

/** GET /architecture/projects/:projectId */
export async function getProject(req, res) {
  assertArchitectureTenant(req);
  const detail = await getArchitectureProjectDetail(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.user._id,
    workspaceRole(req)
  );
  return res.json(detail);
}

/** PATCH /architecture/projects/:projectId */
export async function patchProject(req, res) {
  assertArchitectureTenant(req);
  const project = await updateArchitectureProject(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    workspaceRole(req),
    req.body
  );
  return res.json({ project });
}

/** DELETE /architecture/projects/:projectId */
export async function removeProject(req, res) {
  assertArchitectureTenant(req);
  const result = await deleteArchitectureProject(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    workspaceRole(req)
  );
  return res.json(result);
}

/** POST /architecture/projects/:projectId/users */
export async function postProjectUsers(req, res) {
  assertArchitectureTenant(req);
  const assignments = req.body.assignments ?? req.body.users ?? [];
  const detail = await assignProjectUsers({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    projectId: req.params.projectId,
    workspaceRole: workspaceRole(req),
    assignerId: req.user._id,
    assignments,
  });
  return res.json(detail);
}

/** POST /architecture/projects/:projectId/tasks */
export async function postProjectTask(req, res) {
  assertArchitectureTenant(req);
  const task = await createProjectTask({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    projectId: req.params.projectId,
    workspaceRole: workspaceRole(req),
    creatorId: req.user._id,
    body: req.body,
  });
  return res.status(201).json({ task });
}

/** POST /architecture/projects/:projectId/documents */
export async function postProjectDocument(req, res) {
  assertArchitectureTenant(req);
  const plan = await createProjectDocument({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    projectId: req.params.projectId,
    userId: req.user._id,
    workspaceRole: workspaceRole(req),
    body: req.body,
  });
  return res.status(201).json({ document: plan });
}

/** POST /architecture/projects/:projectId/calendar */
export async function postProjectCalendar(req, res) {
  assertArchitectureTenant(req);
  const event = await createProjectCalendarEvent({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    projectId: req.params.projectId,
    workspaceRole: workspaceRole(req),
    creatorId: req.user._id,
    body: req.body,
  });
  return res.status(201).json({ event });
}

/** GET /architecture/projects/:projectId/calendar */
export async function getProjectCalendar(req, res) {
  assertArchitectureTenant(req);
  const calendar = await fetchProjectCalendar(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.user._id,
    workspaceRole(req)
  );
  return res.json({ calendar });
}
