import { ApiError } from "../utils/ApiError.js";
import { resolveArchitecturePersona } from "../services/architectTechnicianService.js";
import {
  getClientHub,
  clientPatchRevision,
  clientRequestAccess,
  markClientNotificationsRead,
} from "../services/architectureClientService.js";

function assertArchitectureTenant(req) {
  const sector = req.tenant?.sector ?? req.effectiveAccess?.scope?.sector;
  if (sector !== "architecture") {
    throw ApiError.forbidden("Architecture workspace requires an Architecture sector tenant");
  }
}

function assertClientRole(req) {
  const role = req.effectiveAccess?.workspaceRole ?? req.workspaceAccess?.workspaceRole ?? "member";
  const persona = resolveArchitecturePersona(role);
  if (persona !== "client") {
    throw ApiError.forbidden("This endpoint is for client stakeholders only");
  }
}

export async function getHub(req, res) {
  assertArchitectureTenant(req);
  assertClientRole(req);
  const hub = await getClientHub(req.user.tenantId, req.workspace._id, req.user._id);
  return res.json(hub);
}

export async function patchRevision(req, res) {
  assertArchitectureTenant(req);
  assertClientRole(req);
  const revision = await clientPatchRevision(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.revisionId,
    req.body
  );
  return res.json({ revision });
}

export async function postRequestAccess(req, res) {
  assertArchitectureTenant(req);
  assertClientRole(req);
  const result = await clientRequestAccess(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.json(result);
}

export async function postNotificationsRead(req, res) {
  assertArchitectureTenant(req);
  assertClientRole(req);
  await markClientNotificationsRead(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body.ids
  );
  return res.json({ ok: true });
}
