import { ApiError } from "../utils/ApiError.js";
import * as workflow from "../services/designWorkflowService.js";

function assertDesignTenant(req) {
  if (req.tenant?.sector !== "design") {
    throw ApiError.forbidden("Design agency modules are only available for Design & Communication tenants");
  }
}

function role(req) {
  return (
    req.effectiveAccess?.workspaceRole ??
    req.workspaceAccess?.workspaceRole ??
    "member"
  );
}

export async function getCalendar(req, res) {
  assertDesignTenant(req);
  const data = await workflow.getWorkflowCalendar(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req),
    req.query
  );
  return res.json(data);
}

export async function getTeam(req, res) {
  assertDesignTenant(req);
  const data = await workflow.getTeamWorkflow(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req)
  );
  return res.json(data);
}

export async function createEntry(req, res) {
  assertDesignTenant(req);
  const title = req.body.title?.trim();
  if (!title) throw ApiError.badRequest("title is required");
  const entry = await workflow.createWorkflowEntry(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ entry });
}

export async function updateEntry(req, res) {
  assertDesignTenant(req);
  const entry = await workflow.updateWorkflowEntry(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.entryId,
    req.body,
    role(req)
  );
  if (!entry) throw ApiError.notFound("Entry not found or not allowed");
  return res.json({ entry });
}

export async function listDailyReports(req, res) {
  assertDesignTenant(req);
  const data = await workflow.listDailyReports(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req),
    req.query
  );
  return res.json(data);
}

export async function createDailyReport(req, res) {
  assertDesignTenant(req);
  const title = req.body.title?.trim();
  if (!title) throw ApiError.badRequest("title is required");
  const entry = await workflow.createWorkflowEntry(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    { ...req.body, entryType: "daily_report" }
  );
  return res.status(201).json({ report: entry });
}

export async function postTaskProgress(req, res) {
  assertDesignTenant(req);
  const result = await workflow.recordTaskProgress(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    { ...req.body, taskId: req.params.taskId }
  );
  if (!result) throw ApiError.notFound("Task not found");
  return res.json(result);
}

export async function postComment(req, res) {
  assertDesignTenant(req);
  const body = req.body.body?.trim();
  if (!body) throw ApiError.badRequest("body is required");
  if (!req.body.entryId) throw ApiError.badRequest("entryId is required");
  const comment = await workflow.postWorkflowComment(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ comment });
}

export async function getAnalytics(req, res) {
  assertDesignTenant(req);
  const data = await workflow.getWorkflowAnalytics(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req)
  );
  return res.json(data);
}

export async function assignPmNote(req, res) {
  assertDesignTenant(req);
  if (!req.body.targetUserId) throw ApiError.badRequest("targetUserId is required");
  const title = req.body.title?.trim();
  if (!title) throw ApiError.badRequest("title is required");
  const entry = await workflow.assignPmWorkflowNote(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ entry });
}
