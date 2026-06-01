import { ApiError } from "../utils/ApiError.js";
import { normalizeSector } from "../utils/roles.js";
import {
  assertCanWrite,
  assertTeamLeader,
  createDailyLog,
  updateDailyLog,
  listDailyLogs,
  listResourceLinks,
  createResourceLink,
  listApprovals,
  reviewApproval,
  listComments,
  addEntityComment,
  listActivityLogs,
  getAnalytics,
  getProjectDetail,
  addDocumentVersion,
  listDocumentVersions,
} from "../services/customCollaborationService.js";
import { getMemberCalendarData } from "../services/customProductivityService.js";

function assertCustomTenant(req) {
  const sector = normalizeSector(req.tenant?.sector);
  if (sector !== "custom") {
    throw ApiError.forbidden("Custom productivity is only available for Custom Workspace tenants");
  }
}

function scope(req) {
  return {
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
  };
}

/** GET /custom/daily-logs */
export async function getDailyLogs(req, res) {
  assertCustomTenant(req);
  const logs = await listDailyLogs(req.user.tenantId, req.workspace._id, req.query, {
    id: req.user._id,
    role: req.workspaceAccess?.workspaceRole,
  });
  return res.json({ logs });
}

/** POST /custom/daily-logs */
export async function postDailyLog(req, res) {
  assertCustomTenant(req);
  if (!req.body.title?.trim()) throw ApiError.badRequest("title is required");
  const log = await createDailyLog(req, req.body);
  return res.status(201).json({ log });
}

/** PATCH /custom/daily-logs/:logId */
export async function patchDailyLog(req, res) {
  assertCustomTenant(req);
  const log = await updateDailyLog(req, req.params.logId, req.body);
  return res.json({ log });
}

/** GET /custom/resources */
export async function getResources(req, res) {
  assertCustomTenant(req);
  const resources = await listResourceLinks(req.user.tenantId, req.workspace._id, req.query);
  return res.json({ resources });
}

/** POST /custom/resources */
export async function postResource(req, res) {
  assertCustomTenant(req);
  const resource = await createResourceLink(req, req.body);
  return res.status(201).json({ resource });
}

/** GET /custom/approvals */
export async function getApprovals(req, res) {
  assertCustomTenant(req);
  const approvals = await listApprovals(
    req.user.tenantId,
    req.workspace._id,
    req.query.status,
  );
  return res.json({ approvals });
}

/** PATCH /custom/approvals/:approvalId */
export async function patchApproval(req, res) {
  assertCustomTenant(req);
  const { status, reviewComment } = req.body;
  if (!["approved", "rejected", "revision_requested"].includes(status)) {
    throw ApiError.badRequest("Invalid status");
  }
  const approval = await reviewApproval(req, req.params.approvalId, { status, reviewComment });
  return res.json({ approval });
}

/** GET /custom/comments */
export async function getComments(req, res) {
  assertCustomTenant(req);
  const { entityType, entityId } = req.query;
  if (!entityType || !entityId) throw ApiError.badRequest("entityType and entityId required");
  const comments = await listComments(
    req.user.tenantId,
    req.workspace._id,
    entityType,
    entityId,
  );
  return res.json({ comments });
}

/** POST /custom/comments */
export async function postComment(req, res) {
  assertCustomTenant(req);
  const { entityType, entityId, body } = req.body;
  if (!entityType || !entityId) throw ApiError.badRequest("entityType and entityId required");
  const comment = await addEntityComment(req, { entityType, entityId, body });
  return res.status(201).json({ comment });
}

/** GET /custom/activity */
export async function getActivity(req, res) {
  assertCustomTenant(req);
  const activities = await listActivityLogs(
    req.user.tenantId,
    req.workspace._id,
    Number(req.query.limit) || 50,
  );
  return res.json({ activities });
}

/** GET /custom/analytics */
export async function getAnalyticsHandler(req, res) {
  assertCustomTenant(req);
  const analytics = await getAnalytics(req.user.tenantId, req.workspace._id);
  return res.json({ analytics });
}

/** GET /custom/projects/:projectId/detail */
export async function getProjectDetailHandler(req, res) {
  assertCustomTenant(req);
  const detail = await getProjectDetail(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
  );
  if (!detail) throw ApiError.notFound("Project not found");
  return res.json(detail);
}

/** POST /custom/documents/:documentId/versions */
export async function postDocumentVersion(req, res) {
  assertCustomTenant(req);
  const file = req.file;
  if (!file) throw ApiError.badRequest("file is required");
  const result = await addDocumentVersion(req, req.params.documentId, file);
  return res.status(201).json(result);
}

/** GET /custom/documents/:documentId/versions */
export async function getDocumentVersions(req, res) {
  assertCustomTenant(req);
  const versions = await listDocumentVersions(
    req.user.tenantId,
    req.workspace._id,
    req.params.documentId,
  );
  return res.json({ versions });
}

/** GET /custom/members/:userId/calendar */
export async function getMemberCalendar(req, res) {
  assertCustomTenant(req);
  const userId = req.params.userId;
  const role = req.workspaceAccess?.workspaceRole ?? "member";

  if (!["owner", "admin", "manager"].includes(role) && String(userId) !== String(req.user._id)) {
    throw ApiError.forbidden("Cannot view another member's calendar");
  }

  const s = scope(req);
  const payload = await getMemberCalendarData({
    tenantId: s.tenantId,
    workspaceId: s.workspaceId,
    memberUserId: userId,
    viewerId: req.user._id,
    workspaceRole: role,
    from: req.query.from,
    to: req.query.to,
  });

  return res.json(payload);
}
