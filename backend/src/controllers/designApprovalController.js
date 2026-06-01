import { ApiError } from "../utils/ApiError.js";
import * as approvals from "../services/designApprovalService.js";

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

export async function listApprovals(req, res) {
  assertDesignTenant(req);
  const data = await approvals.listApprovals(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req),
    req.query
  );
  return res.json(data);
}

export async function getApproval(req, res) {
  assertDesignTenant(req);
  const detail = await approvals.getApprovalDetail(
    req.user.tenantId,
    req.workspace._id,
    req.params.approvalId
  );
  if (!detail) throw ApiError.notFound("Approval not found");
  return res.json(detail);
}

export async function approveItem(req, res) {
  assertDesignTenant(req);
  try {
    const approval = await approvals.applyApprovalAction(
      req.user.tenantId,
      req.workspace._id,
      req.user._id,
      req.params.approvalId,
      "approve",
      req.body
    );
    if (!approval) throw ApiError.notFound("Approval not found");
    return res.json({ approval });
  } catch (e) {
    if (e.message?.includes("required")) throw ApiError.badRequest(e.message);
    throw e;
  }
}

export async function rejectItem(req, res) {
  assertDesignTenant(req);
  try {
    const approval = await approvals.applyApprovalAction(
      req.user.tenantId,
      req.workspace._id,
      req.user._id,
      req.params.approvalId,
      "reject",
      req.body
    );
    if (!approval) throw ApiError.notFound("Approval not found");
    return res.json({ approval });
  } catch (e) {
    if (e.message?.includes("required")) throw ApiError.badRequest(e.message);
    throw e;
  }
}

export async function requestRevision(req, res) {
  assertDesignTenant(req);
  try {
    const approval = await approvals.applyApprovalAction(
      req.user.tenantId,
      req.workspace._id,
      req.user._id,
      req.params.approvalId,
      "revision",
      req.body
    );
    if (!approval) throw ApiError.notFound("Approval not found");
    return res.json({ approval });
  } catch (e) {
    if (e.message?.includes("required")) throw ApiError.badRequest(e.message);
    throw e;
  }
}

export async function postComment(req, res) {
  assertDesignTenant(req);
  const body = req.body.body?.trim();
  if (!body) throw ApiError.badRequest("body is required");
  const comment = await approvals.postApprovalComment(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.approvalId,
    req.body
  );
  if (!comment) throw ApiError.notFound("Approval not found");
  return res.status(201).json({ comment });
}

export async function createSubmission(req, res) {
  assertDesignTenant(req);
  const title = req.body.title?.trim();
  if (!title) throw ApiError.badRequest("title is required");
  const result = await approvals.createSubmission(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req),
    req.body
  );
  return res.status(201).json(result);
}

export async function listRevisions(req, res) {
  assertDesignTenant(req);
  const data = await approvals.listRevisions(req.user.tenantId, req.workspace._id);
  return res.json(data);
}

export async function pendingDeliverables(req, res) {
  assertDesignTenant(req);
  const data = await approvals.listPendingDeliverables(req.user.tenantId, req.workspace._id);
  return res.json(data);
}

export async function getAnalytics(req, res) {
  assertDesignTenant(req);
  const data = await approvals.getApprovalAnalytics(
    req.user.tenantId,
    req.workspace._id,
    role(req)
  );
  return res.json(data);
}

export async function clientFeedback(req, res) {
  assertDesignTenant(req);
  const approval = await approvals.applyApprovalAction(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.approvalId,
    "client_feedback",
    req.body
  );
  if (!approval) throw ApiError.notFound("Approval not found");
  return res.json({ approval });
}
