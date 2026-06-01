import * as projectService from "../services/designFoundation/projectService.js";
import * as taskService from "../services/designFoundation/taskService.js";
import * as approvalService from "../services/designFoundation/approvalService.js";
import * as workflowService from "../services/designFoundation/workflowService.js";
import * as fileService from "../services/designFoundation/fileService.js";
import * as commentService from "../services/designFoundation/commentService.js";
import * as notificationService from "../services/designFoundation/notificationService.js";
import * as analyticsService from "../services/designFoundation/analyticsService.js";

function ctx(req) {
  return {
    tenantId: req.tenantId,
    workspaceId: req.workspace._id,
    userId: req.user._id,
  };
}

// ——— Projects ———
export async function listProjects(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const projects = await projectService.listProjects(tenantId, workspaceId, {
    ...req.query,
    userId,
  });
  res.json({ projects });
}

export async function createProject(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const project = await projectService.createProject(tenantId, workspaceId, userId, req.body);
  res.status(201).json({ project });
}

export async function getProject(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const detail = await projectService.fetchProjectDetail(tenantId, workspaceId, req.params.projectId);
  res.json(detail);
}

export async function updateProject(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const project = await projectService.updateProject(
    tenantId,
    workspaceId,
    userId,
    req.params.projectId,
    req.body
  );
  res.json({ project });
}

export async function deleteProject(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const project = await projectService.archiveProject(
    tenantId,
    workspaceId,
    userId,
    req.params.projectId
  );
  res.json({ project });
}

export async function assignProjectUsers(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const project = await projectService.assignUsers(
    tenantId,
    workspaceId,
    userId,
    req.params.projectId,
    req.body
  );
  res.json({ project });
}

// ——— Tasks ———
export async function listTasks(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const tasks = await taskService.listTasks(tenantId, workspaceId, req.query);
  res.json({ tasks });
}

export async function createTask(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const task = await taskService.createTask(tenantId, workspaceId, userId, req.body);
  res.status(201).json({ task });
}

export async function updateTask(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const task = await taskService.updateTask(
    tenantId,
    workspaceId,
    userId,
    req.params.taskId,
    req.body
  );
  res.json({ task });
}

export async function moveTask(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const task = await taskService.moveTaskStatus(
    tenantId,
    workspaceId,
    userId,
    req.params.taskId,
    req.body
  );
  res.json({ task });
}

export async function assignTask(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const task = await taskService.assignTask(
    tenantId,
    workspaceId,
    userId,
    req.params.taskId,
    req.body
  );
  res.json({ task });
}

export async function commentOnTask(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const comment = await taskService.commentTask(
    tenantId,
    workspaceId,
    userId,
    req.params.taskId,
    req.body
  );
  res.status(201).json({ comment });
}

export async function requestTaskApproval(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const approval = await taskService.requestApproval(
    tenantId,
    workspaceId,
    userId,
    req.params.taskId,
    req.body
  );
  res.status(201).json({ approval });
}

// ——— Approvals ———
export async function listApprovals(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const approvals = await approvalService.fetchPendingApprovals(tenantId, workspaceId, req.query);
  res.json({ approvals });
}

export async function approveItem(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const approval = await approvalService.approve(
    tenantId,
    workspaceId,
    userId,
    req.params.approvalId,
    req.body
  );
  res.json({ approval });
}

export async function rejectItem(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const approval = await approvalService.reject(
    tenantId,
    workspaceId,
    userId,
    req.params.approvalId,
    req.body
  );
  res.json({ approval });
}

export async function requestApprovalChanges(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const approval = await approvalService.requestChanges(
    tenantId,
    workspaceId,
    userId,
    req.params.approvalId,
    req.body
  );
  res.json({ approval });
}

// ——— Files ———
export async function listFiles(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const files = await fileService.listFiles(tenantId, workspaceId, req.query);
  res.json({ files });
}

export async function uploadFile(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const file = await fileService.upload({
    tenantId,
    workspaceId,
    userId,
    projectId: req.body.projectId ?? req.params.projectId,
    taskId: req.body.taskId,
    file: req.file,
    folder: req.body.folder,
  });
  res.status(201).json({ file });
}

export async function createFileVersion(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const file = await fileService.createVersion(
    tenantId,
    workspaceId,
    userId,
    req.params.fileId,
    req.file
  );
  res.status(201).json({ file });
}

export async function getFile(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const file = await fileService.preview(tenantId, workspaceId, req.params.fileId);
  res.json({ file });
}

export async function commentOnFile(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const file = await fileService.attachComment(
    tenantId,
    workspaceId,
    userId,
    req.params.fileId,
    req.body
  );
  res.json({ file });
}

// ——— Workflow ———
export async function createWorkflowLog(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const log = await workflowService.createDailyLog(tenantId, workspaceId, userId, req.body);
  res.status(201).json({ log });
}

export async function getTeamWorkflow(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const logs = await workflowService.fetchTeamWorkflow(tenantId, workspaceId, req.query);
  res.json({ logs });
}

export async function getActivity(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const activity = await workflowService.fetchUserActivity(tenantId, workspaceId, req.query);
  res.json({ activity });
}

// ——— Comments ———
export async function listComments(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const comments = await commentService.listComments(tenantId, workspaceId, req.query);
  res.json({ comments });
}

export async function createComment(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const comment = await commentService.createComment(tenantId, workspaceId, userId, req.body);
  res.status(201).json({ comment });
}

export async function updateComment(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const comment = await commentService.updateComment(
    tenantId,
    workspaceId,
    userId,
    req.params.commentId,
    req.body
  );
  res.json({ comment });
}

// ——— Notifications ———
export async function listNotifications(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const notifications = await notificationService.listNotifications(
    tenantId,
    workspaceId,
    userId,
    req.query
  );
  res.json({ notifications });
}

export async function markNotificationRead(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const notification = await notificationService.markRead(
    tenantId,
    workspaceId,
    userId,
    req.params.notificationId
  );
  res.json({ notification });
}

export async function markAllNotificationsRead(req, res) {
  const { tenantId, workspaceId, userId } = ctx(req);
  const result = await notificationService.markAllRead(tenantId, workspaceId, userId);
  res.json(result);
}

// ——— Analytics ———
export async function getWorkspaceAnalytics(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const analytics = await analyticsService.workspaceAnalytics(tenantId, workspaceId);
  res.json({ analytics });
}

export async function getProjectAnalytics(req, res) {
  const { tenantId, workspaceId } = ctx(req);
  const analytics = await analyticsService.fetchProjectAnalytics(
    tenantId,
    workspaceId,
    req.params.projectId
  );
  res.json({ analytics });
}
