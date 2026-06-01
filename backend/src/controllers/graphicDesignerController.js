import { ApiError } from "../utils/ApiError.js";
import {
  getGraphicDesignerHub,
  updateDesignerTask,
  createDesignerUpload,
  addUploadVersion,
  addFeedbackComment,
  submitDesignerApproval,
  markDesignerNotificationsRead,
  addDesignerTaskComment,
} from "../services/graphicDesignerService.js";

function assertDesignTenant(req) {
  if (req.tenant?.sector !== "design") {
    throw ApiError.forbidden("Graphic Designer workspace requires a Design & Communication tenant");
  }
}

function assertGraphicDesigner(req) {
  const role =
    req.effectiveAccess?.workspaceRole ??
    req.workspaceAccess?.workspaceRole ??
    "member";
  const allowed = new Set(["owner", "admin", "manager", "member"]);
  if (!allowed.has(role)) {
    throw ApiError.forbidden("Graphic Designer workspace access required");
  }
}

export async function getHub(req, res) {
  assertDesignTenant(req);
  const hub = await getGraphicDesignerHub(req.user.tenantId, req.workspace._id, req.user._id);
  return res.json(hub);
}

export async function patchTask(req, res) {
  assertDesignTenant(req);
  assertGraphicDesigner(req);
  const task = await updateDesignerTask(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.taskId,
    req.body
  );
  if (!task) throw ApiError.notFound("Task not found");
  return res.json({ task });
}

export async function postUpload(req, res) {
  assertDesignTenant(req);
  assertGraphicDesigner(req);
  const upload = await createDesignerUpload(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ upload });
}

export async function postUploadVersion(req, res) {
  assertDesignTenant(req);
  assertGraphicDesigner(req);
  const upload = await addUploadVersion(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.uploadId,
    req.body
  );
  if (!upload) throw ApiError.notFound("Upload not found");
  return res.json({ upload });
}

export async function postFeedback(req, res) {
  assertDesignTenant(req);
  assertGraphicDesigner(req);
  const comment = await addFeedbackComment(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ comment });
}

export async function postApproval(req, res) {
  assertDesignTenant(req);
  assertGraphicDesigner(req);
  const approval = await submitDesignerApproval(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ approval });
}

export async function postTaskComment(req, res) {
  assertDesignTenant(req);
  assertGraphicDesigner(req);
  if (!req.body?.body?.trim()) throw ApiError.badRequest("body required");
  const comment = await addDesignerTaskComment(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.taskId,
    req.body
  );
  if (!comment) throw ApiError.notFound("Task not found");
  return res.status(201).json({ comment });
}

export async function postNotificationsRead(req, res) {
  assertDesignTenant(req);
  await markDesignerNotificationsRead(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body.ids
  );
  return res.json({ ok: true });
}
