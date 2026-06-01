import { ApiError } from "../utils/ApiError.js";
import { resolveArchitecturePersona } from "../services/architectTechnicianService.js";
import {
  getArchitectHub,
  updateArchitectTask,
  createArchitectPlan,
  patchRevision,
  markArchitectureNotificationsRead,
} from "../services/architectTechnicianService.js";
import { getClientHub } from "../services/architectureClientService.js";

function assertArchitectureTenant(req) {
  const sector = req.tenant?.sector ?? req.effectiveAccess?.scope?.sector;
  if (sector !== "architecture") {
    throw ApiError.forbidden("Architecture workspace requires an Architecture sector tenant");
  }
}

export async function getHub(req, res) {
  assertArchitectureTenant(req);
  const workspaceRole =
    req.effectiveAccess?.workspaceRole ?? req.workspaceAccess?.workspaceRole ?? "member";
  if (resolveArchitecturePersona(workspaceRole) === "client") {
    const hub = await getClientHub(req.user.tenantId, req.workspace._id, req.user._id);
    return res.json(hub);
  }
  const perms = req.effectiveAccess?.permissions ?? req.workspaceAccess?.permissions ?? [];
  const hub = await getArchitectHub(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    workspaceRole,
    perms
  );
  return res.json(hub);
}

export async function patchTask(req, res) {
  assertArchitectureTenant(req);
  const task = await updateArchitectTask(
    req.user.tenantId,
    req.workspace._id,
    req.params.taskId,
    req.body
  );
  if (!task) throw ApiError.notFound("Task not found");
  return res.json({ task });
}

export async function postPlan(req, res) {
  assertArchitectureTenant(req);
  const plan = await createArchitectPlan(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ plan });
}

export async function patchRevisionStatus(req, res) {
  assertArchitectureTenant(req);
  const revision = await patchRevision(
    req.user.tenantId,
    req.workspace._id,
    req.params.revisionId,
    req.body
  );
  if (!revision) throw ApiError.notFound("Revision not found");
  return res.json({ revision });
}

export async function postNotificationsRead(req, res) {
  assertArchitectureTenant(req);
  await markArchitectureNotificationsRead(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body.ids
  );
  return res.json({ ok: true });
}
