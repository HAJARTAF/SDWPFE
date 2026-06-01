import { ApiError } from "../utils/ApiError.js";
import * as client from "../services/designClientService.js";

function assertDesignWorkspace(req) {
  if (req.tenant?.sector !== "design") {
    throw ApiError.badRequest("Design client portal is only available in design workspaces");
  }
}

export async function getHub(req, res) {
  assertDesignWorkspace(req);
  const hub = await client.getClientHub(req.user.tenantId, req.workspace._id, req.user._id);
  return res.json({ hub });
}

export async function getProject(req, res) {
  assertDesignWorkspace(req);
  const data = await client.getClientProjectDetail(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.projectId
  );
  if (!data) throw ApiError.notFound("Project not found");
  return res.json(data);
}

export async function clientFeedback(req, res) {
  assertDesignWorkspace(req);
  const approval = await client.clientApprovalFeedback(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.approvalId,
    req.body
  );
  return res.json({ approval });
}

export async function postComment(req, res) {
  assertDesignWorkspace(req);
  const comment = await client.clientPostApprovalComment(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.approvalId,
    req.body
  );
  return res.json({ comment });
}

export async function markNotificationsRead(req, res) {
  assertDesignWorkspace(req);
  const result = await client.markClientNotificationsRead(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body?.ids
  );
  return res.json(result);
}

export async function linkProjectClients(req, res) {
  assertDesignWorkspace(req);
  const project = await client.linkClientsToProject(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.body,
    req.user._id
  );
  if (!project) throw ApiError.notFound("Project not found");
  return res.json({ project });
}
