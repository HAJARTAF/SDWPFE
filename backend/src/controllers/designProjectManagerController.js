import { ApiError } from "../utils/ApiError.js";
import { resolveDesignPersona } from "../services/designAgencyService.js";
import * as pm from "../services/designProjectManagerService.js";
import * as workspace from "../services/designProjectWorkspaceService.js";
import * as designClient from "../services/designClientService.js";

function scope(req) {
  return { tenantId: req.user.tenantId, workspaceId: req.workspace._id };
}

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

function assertPmAccess(req) {
  assertDesignTenant(req);
  const persona = resolveDesignPersona(role(req));
  if (persona !== "project_manager") {
    throw ApiError.forbidden("Project manager access required");
  }
}

export async function getHub(req, res) {
  assertPmAccess(req);
  const hub = await pm.getPmHub(req.user.tenantId, req.workspace._id, req.user._id);
  return res.json({ ...hub, persona: "project_manager" });
}

export async function listProjects(req, res) {
  assertPmAccess(req);
  const projects = await pm.listPmProjects(req.user.tenantId, req.workspace._id);
  return res.json({ projects });
}

export async function getProject(req, res) {
  assertPmAccess(req);
  const detail = await workspace.getPmProjectWorkspace(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.user._id,
    role(req)
  );
  if (!detail) throw ApiError.notFound("Project not found");
  return res.json(detail);
}

export async function getProjectDiscussion(req, res) {
  assertPmAccess(req);
  const data = await workspace.listProjectDiscussion(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.user._id
  );
  if (!data) throw ApiError.notFound("Project not found");
  return res.json(data);
}

export async function postProjectDiscussion(req, res) {
  assertPmAccess(req);
  const message = await workspace.sendProjectDiscussionMessage(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.user._id,
    req.body
  );
  if (!message) throw ApiError.badRequest("content or attachments required");
  return res.status(201).json({ message });
}

export async function pinProjectDiscussion(req, res) {
  assertPmAccess(req);
  const message = await workspace.pinProjectDiscussionMessage(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.user._id,
    req.params.messageId,
    req.body.pinned !== false
  );
  if (!message) throw ApiError.notFound("Message not found");
  return res.json({ message });
}

export async function deleteProjectDiscussion(req, res) {
  assertPmAccess(req);
  const ok = await workspace.deleteProjectDiscussionMessage(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.user._id,
    req.params.messageId
  );
  if (!ok) throw ApiError.notFound("Message not found");
  return res.json({ ok: true });
}

export async function postProjectFile(req, res) {
  assertPmAccess(req);
  if (!req.file) throw ApiError.badRequest("file is required");
  const fileUrl = workspace.saveDesignUploadToDisk(req.file);
  const upload = await workspace.registerProjectFileUpload(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.user._id,
    {
      taskId: req.body.taskId || undefined,
      title: req.body.title,
      fileName: req.file.originalname,
      fileUrl,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      category: req.body.category ?? "general",
      note: req.body.note ?? "",
    },
    role(req)
  );
  return res.status(201).json({ upload, fileUrl });
}

export async function postProjectFileComment(req, res) {
  assertPmAccess(req);
  if (!req.body.body?.trim() || !req.body.projectId) {
    throw ApiError.badRequest("body and projectId are required");
  }
  const comment = await workspace.addProjectFileComment(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ comment });
}

export async function createProject(req, res) {
  assertPmAccess(req);
  const name = req.body.projectName?.trim() || req.body.name?.trim();
  if (!name) throw ApiError.badRequest("projectName is required");
  const project = await pm.createPmProject(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    { ...req.body, projectName: name }
  );
  return res.status(201).json({ project });
}

export async function updateProject(req, res) {
  assertPmAccess(req);
  const project = await pm.updatePmProject(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.projectId,
    req.body
  );
  if (!project) throw ApiError.notFound("Project not found");
  return res.json({ project });
}

export async function deleteProject(req, res) {
  assertPmAccess(req);
  const ok = await pm.archivePmProject(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.projectId
  );
  if (!ok) throw ApiError.notFound("Project not found");
  return res.json({ ok: true });
}

export async function getKanban(req, res) {
  assertPmAccess(req);
  const board = await pm.getPmKanban(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    role(req),
    req.user._id
  );
  if (!board) throw ApiError.notFound("Project not found");
  return res.json(board);
}

export async function createTask(req, res) {
  assertPmAccess(req);
  if (!req.body.title?.trim()) throw ApiError.badRequest("title is required");
  const task = await pm.createPmTask(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.projectId,
    req.body
  );
  if (!task) throw ApiError.notFound("Project not found");
  return res.status(201).json({ task });
}

export async function updateTask(req, res) {
  assertPmAccess(req);
  const task = await pm.updatePmTask(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.taskId,
    req.body
  );
  if (!task) throw ApiError.notFound("Task not found");
  return res.json({ task });
}

export async function deleteTask(req, res) {
  assertPmAccess(req);
  const ok = await pm.deletePmTask(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.taskId
  );
  if (!ok) throw ApiError.notFound("Task not found");
  return res.json({ ok: true });
}

export async function listProjectComments(req, res) {
  assertPmAccess(req);
  const comments = await pm.listPmProjectComments(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.query.taskId
  );
  return res.json({ comments });
}

export async function moveTask(req, res) {
  assertPmAccess(req);
  const task = await pm.movePmTask(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.taskId,
    req.body
  );
  if (!task) throw ApiError.notFound("Task not found");
  return res.json({ task });
}

export async function getCalendarReview(req, res) {
  assertPmAccess(req);
  const data = await pm.getPmCalendarReview(req.user.tenantId, req.workspace._id);
  return res.json(data);
}

export async function postCalendarComment(req, res) {
  assertPmAccess(req);
  if (!req.body.body?.trim()) throw ApiError.badRequest("body is required");
  const comment = await pm.addPmCalendarComment(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ comment });
}

export async function getWorkflow(req, res) {
  assertPmAccess(req);
  const data = await pm.getPmWorkflow(req.user.tenantId, req.workspace._id);
  return res.json(data);
}

export async function getAnalytics(req, res) {
  assertPmAccess(req);
  const data = await pm.getPmAnalytics(req.user.tenantId, req.workspace._id);
  return res.json(data);
}

export async function listClients(req, res) {
  assertPmAccess(req);
  const clients = await pm.listPmClients(req.user.tenantId, req.workspace._id);
  return res.json({ clients });
}

export async function createClient(req, res) {
  assertPmAccess(req);
  if (!req.body.companyName?.trim()) throw ApiError.badRequest("companyName is required");
  const client = await pm.createPmClient(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ client });
}

export async function updateClient(req, res) {
  assertPmAccess(req);
  const client = await pm.updatePmClient(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.clientId,
    req.body
  );
  if (!client) throw ApiError.notFound("Client not found");
  return res.json({ client });
}

export async function getClient(req, res) {
  assertPmAccess(req);
  const detail = await pm.getPmClientDetail(
    req.user.tenantId,
    req.workspace._id,
    req.params.clientId
  );
  if (!detail) throw ApiError.notFound("Client not found");
  return res.json(detail);
}

export async function archiveClient(req, res) {
  assertPmAccess(req);
  const client = await pm.archivePmClient(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.clientId
  );
  if (!client) throw ApiError.notFound("Client not found");
  return res.json({ client });
}

export async function getProjectCalendar(req, res) {
  assertPmAccess(req);
  const data = await pm.getPmProjectCalendar(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId
  );
  if (!data) throw ApiError.notFound("Project not found");
  return res.json(data);
}

export async function listDeliverables(req, res) {
  assertPmAccess(req);
  const deliverables = await pm.listPmDeliverables(
    req.user.tenantId,
    req.workspace._id,
    req.query.projectId
  );
  return res.json({ deliverables });
}

export async function createDeliverable(req, res) {
  assertPmAccess(req);
  if (!req.body.title?.trim() || !req.body.projectId) {
    throw ApiError.badRequest("title and projectId are required");
  }
  const deliverable = await pm.createPmDeliverable(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ deliverable });
}

export async function postComment(req, res) {
  assertPmAccess(req);
  if (!req.body.body?.trim()) throw ApiError.badRequest("body is required");
  const comment = await pm.addPmProjectComment(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ comment });
}

export async function markNotificationsRead(req, res) {
  assertPmAccess(req);
  await pm.markPmNotificationsRead(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body.ids
  );
  return res.json({ ok: true });
}

export async function linkProjectClients(req, res) {
  assertPmAccess(req);
  const project = await designClient.linkClientsToProject(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    req.body,
    req.user._id
  );
  if (!project) throw ApiError.notFound("Project not found");
  return res.json({ project });
}
