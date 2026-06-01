import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ApiError } from "../utils/ApiError.js";
import { ProductivityProject } from "../models/ProductivityProject.js";
import { ProductivityList } from "../models/ProductivityList.js";
import { ProductivityFolder } from "../models/ProductivityFolder.js";
import { ProductivityTask } from "../models/ProductivityTask.js";
import { ProductivityTaskComment } from "../models/ProductivityTaskComment.js";
import { ProductivityCalendarEvent } from "../models/ProductivityCalendarEvent.js";
import { ProductivityNotification } from "../models/ProductivityNotification.js";
import { ProductivityDashboardWidget } from "../models/ProductivityDashboardWidget.js";
import { ProductivityDocument } from "../models/ProductivityDocument.js";
import {
  ensureCustomProductivitySeed,
  getMergedCustomCalendar,
  getCustomHub,
  getProjectBoard,
  moveTask,
  notifyUser,
} from "../services/customProductivityService.js";
import {
  recordActivity,
  requestApproval,
  notifyWorkspaceLeaders,
  assertCanWrite,
} from "../services/customCollaborationService.js";
import { normalizeSector } from "../utils/roles.js";
import { ProductivityFileVersion } from "../models/ProductivityFileVersion.js";

function scope(req) {
  return {
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
  };
}

function assertCustomTenant(req) {
  const sector = normalizeSector(req.tenant?.sector);
  if (sector !== "custom") {
    throw ApiError.forbidden("Custom productivity is only available for Custom Workspace tenants");
  }
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CUSTOM_UPLOAD_ROOT = path.join(__dirname, "../../uploads/custom");

function ensureCustomUploadDir(workspaceId) {
  const dir = path.join(CUSTOM_UPLOAD_ROOT, String(workspaceId));
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function kindFromMime(mime) {
  if (!mime) return "File";
  if (mime.includes("pdf")) return "PDF";
  if (mime.startsWith("image/")) return "Image";
  if (mime.includes("spreadsheet") || mime.includes("excel") || mime.includes("csv")) {
    return "Spreadsheet";
  }
  if (mime.includes("word") || mime.includes("document") || mime.includes("text")) {
    return "Document";
  }
  return "File";
}

/** GET /custom/hub */
export async function getHub(req, res) {
  assertCustomTenant(req);
  const hub = await getCustomHub(req.user.tenantId, req.workspace._id, req.user._id);
  return res.json(hub);
}

/** GET /custom/projects */
export async function listProjects(req, res) {
  assertCustomTenant(req);
  await ensureCustomProductivitySeed({ ...scope(req), userId: req.user._id });
  const projects = await ProductivityProject.find({ ...scope(req), archived: false })
    .sort({ updatedAt: -1 })
    .lean();
  return res.json({ projects: projects.map((p) => ({ ...p, id: String(p._id) })) });
}

/** POST /custom/projects */
export async function createProject(req, res) {
  assertCustomTenant(req);
  assertCanWrite(req);
  const { name, description, color } = req.body;
  if (!name?.trim()) throw ApiError.badRequest("name is required");

  const project = await ProductivityProject.create({
    ...scope(req),
    name: name.trim(),
    description: description ?? "",
    color,
    createdBy: req.user._id,
  });

  const lists = [
    { name: "To Do", statusGroup: "todo", order: 0 },
    { name: "In Progress", statusGroup: "in_progress", order: 1 },
    { name: "Review", statusGroup: "review", order: 2 },
    { name: "Done", statusGroup: "done", order: 3 },
  ];
  for (const def of lists) {
    await ProductivityList.create({
      ...scope(req),
      projectId: project._id,
      ...def,
    });
  }

  return res.status(201).json({ project: project.toJSON() });
}

/** GET /custom/projects/:projectId/board */
export async function getBoard(req, res) {
  assertCustomTenant(req);
  const board = await getProjectBoard(req.user.tenantId, req.workspace._id, req.params.projectId);
  if (!board) throw ApiError.notFound("Project not found");
  return res.json(board);
}

/** POST /custom/lists */
export async function createList(req, res) {
  assertCustomTenant(req);
  const { projectId, name, statusGroup } = req.body;
  if (!projectId || !name?.trim()) throw ApiError.badRequest("projectId and name required");

  const count = await ProductivityList.countDocuments({ projectId });
  const list = await ProductivityList.create({
    ...scope(req),
    projectId,
    name: name.trim(),
    statusGroup: statusGroup ?? "todo",
    order: count,
  });
  return res.status(201).json({ list: list.toJSON() });
}

/** POST /custom/tasks */
export async function createTask(req, res) {
  assertCustomTenant(req);
  const {
    projectId,
    listId,
    title,
    description,
    status,
    priority,
    labels,
    dueDate,
    assigneeIds,
    subtasks,
    isPersonal,
  } = req.body;
  if (!projectId || !listId || !title?.trim()) {
    throw ApiError.badRequest("projectId, listId, and title are required");
  }
  assertCanWrite(req);

  const list = await ProductivityList.findOne({ _id: listId, projectId });
  if (!list) throw ApiError.notFound("List not found");

  const personal = Boolean(isPersonal);
  const finalAssignees =
    personal && (!assigneeIds || assigneeIds.length === 0)
      ? [req.user._id]
      : (assigneeIds ?? []);

  const count = await ProductivityTask.countDocuments({ listId });
  const task = await ProductivityTask.create({
    ...scope(req),
    projectId,
    listId,
    title: title.trim(),
    description: description ?? "",
    status: status ?? list.statusGroup,
    priority: priority ?? "medium",
    labels: labels ?? [],
    dueDate: dueDate ? new Date(dueDate) : null,
    assigneeIds: finalAssignees,
    subtasks: subtasks ?? [],
    isPersonal: personal,
    order: count,
    createdBy: req.user._id,
  });

  await recordActivity({
    ...scope(req),
    actorId: req.user._id,
    type: "task_created",
    title: `Task created: ${task.title}`,
    projectId: task.projectId,
    entityType: "task",
    entityId: task._id,
  });

  for (const uid of assigneeIds ?? []) {
    if (String(uid) !== String(req.user._id)) {
      await notifyUser({
        ...scope(req),
        userId: uid,
        type: "task_assigned",
        title: `Assigned: ${task.title}`,
        body: description?.slice(0, 120) ?? "",
        linkView: "tasks",
      });
    }
  }

  return res.status(201).json({ task: task.toJSON() });
}

/** PATCH /custom/tasks/:taskId */
export async function updateTask(req, res) {
  assertCustomTenant(req);
  assertCanWrite(req);
  const task = await ProductivityTask.findOne({ ...scope(req), _id: req.params.taskId });
  if (!task) throw ApiError.notFound("Task not found");

  const fields = [
    "title",
    "description",
    "status",
    "priority",
    "labels",
    "dueDate",
    "assigneeIds",
    "subtasks",
    "listId",
    "order",
  ];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      if (f === "dueDate") task.dueDate = req.body.dueDate ? new Date(req.body.dueDate) : null;
      else task[f] = req.body[f];
    }
  }
  await task.save();
  return res.json({ task: task.toJSON() });
}

/** PATCH /custom/tasks/:taskId/move */
export async function moveTaskHandler(req, res) {
  assertCustomTenant(req);
  const task = await moveTask({
    ...scope(req),
    taskId: req.params.taskId,
    listId: req.body.listId,
    order: req.body.order,
    status: req.body.status,
  });
  if (!task) throw ApiError.notFound("Task not found");
  return res.json({ task });
}

/** GET /custom/tasks */
export async function listTasks(req, res) {
  assertCustomTenant(req);
  const filter = { ...scope(req) };
  if (req.query.projectId) filter.projectId = req.query.projectId;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.mine === "personal") {
    filter.isPersonal = true;
    filter.createdBy = req.user._id;
  }
  if (req.query.mine === "assigned") {
    filter.assigneeIds = req.user._id;
  }
  const role = req.workspaceAccess?.workspaceRole;
  const isLeader = ["owner", "admin", "manager"].includes(role);
  if (!isLeader && !req.query.mine) {
    filter.$or = [{ isPersonal: { $ne: true } }, { createdBy: req.user._id }];
  }
  const tasks = await ProductivityTask.find(filter).sort({ dueDate: 1, order: 1 }).lean();
  return res.json({ tasks: tasks.map((t) => ({ ...t, id: String(t._id) })) });
}

/** POST /custom/tasks/:taskId/comments */
export async function addComment(req, res) {
  assertCustomTenant(req);
  assertCanWrite(req);
  const { body } = req.body;
  if (!body?.trim()) throw ApiError.badRequest("body is required");

  const task = await ProductivityTask.findOne({ ...scope(req), _id: req.params.taskId });
  if (!task) throw ApiError.notFound("Task not found");

  const comment = await ProductivityTaskComment.create({
    tenantId: req.user.tenantId,
    taskId: task._id,
    userId: req.user._id,
    body: body.trim(),
  });

  for (const uid of task.assigneeIds ?? []) {
    if (String(uid) !== String(req.user._id)) {
      await notifyUser({
        ...scope(req),
        userId: uid,
        type: "mention",
        title: `Comment on ${task.title}`,
        body: body.slice(0, 120),
        linkView: "tasks",
      });
    }
  }

  return res.status(201).json({ comment: comment.toJSON() });
}

/** GET /custom/calendar — stored events plus task due dates and project creation days */
export async function listCalendar(req, res) {
  assertCustomTenant(req);
  const s = scope(req);
  const role = req.workspaceAccess?.workspaceRole ?? "member";
  const events = await getMergedCustomCalendar({
    tenantId: s.tenantId,
    workspaceId: s.workspaceId,
    viewerId: req.user._id,
    workspaceRole: role,
    mineOnly: req.query.mine === "1",
    from: req.query.from,
    to: req.query.to,
    calendarUserId: req.query.userId || null,
  });
  return res.json({ events });
}

/** POST /custom/calendar */
export async function createCalendarEvent(req, res) {
  assertCustomTenant(req);
  assertCanWrite(req);
  const {
    title,
    startAt,
    endAt,
    eventType,
    projectId,
    taskId,
    description,
    allDay,
    priority,
    status,
    completionPercentage,
    links,
    attachments,
    userId,
  } = req.body;
  if (!title || !startAt || !endAt) throw ApiError.badRequest("title, startAt, endAt required");

  const event = await ProductivityCalendarEvent.create({
    ...scope(req),
    title,
    description: description ?? "",
    eventType: eventType ?? "meeting",
    startAt: new Date(startAt),
    endAt: new Date(endAt),
    allDay: !!allDay,
    projectId: projectId || null,
    taskId: taskId || null,
    userId: userId || req.user._id,
    priority: priority ?? "medium",
    status: status ?? "planned",
    completionPercentage: Number(completionPercentage) || 0,
    links: links ?? [],
    attachments: attachments ?? [],
    createdBy: req.user._id,
  });

  await recordActivity({
    ...scope(req),
    actorId: req.user._id,
    type: "calendar_updated",
    title: `Calendar: ${event.title}`,
    projectId: event.projectId,
    entityType: "calendar_entry",
    entityId: event._id,
  });

  return res.status(201).json({ event: event.toJSON() });
}

/** GET /custom/notifications */
export async function listNotifications(req, res) {
  assertCustomTenant(req);
  const rows = await ProductivityNotification.find({
    ...scope(req),
    userId: req.user._id,
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return res.json({
    notifications: rows.map((n) => ({ ...n, id: String(n._id), read: Boolean(n.readAt) })),
    unreadCount: rows.filter((n) => !n.readAt).length,
  });
}

/** POST /custom/notifications/read-all */
export async function markAllNotificationsRead(req, res) {
  assertCustomTenant(req);
  await ProductivityNotification.updateMany(
    { ...scope(req), userId: req.user._id, readAt: null },
    { readAt: new Date() }
  );
  return res.json({ ok: true });
}

/** GET /custom/documents */
export async function listDocuments(req, res) {
  assertCustomTenant(req);
  const docs = await ProductivityDocument.find(scope(req)).sort({ createdAt: -1 }).lean();
  return res.json({ documents: docs.map((d) => ({ ...d, id: String(d._id) })) });
}

/** POST /custom/documents */
export async function createDocument(req, res) {
  assertCustomTenant(req);
  assertCanWrite(req);
  const { name, kind, mimeType, sizeBytes, url, projectId } = req.body;
  if (!name?.trim()) throw ApiError.badRequest("name is required");

  const doc = await ProductivityDocument.create({
    ...scope(req),
    name: name.trim(),
    kind: kind ?? "File",
    mimeType,
    sizeBytes,
    url,
    projectId: projectId || null,
    uploadedBy: req.user._id,
  });
  return res.status(201).json({ document: doc.toJSON() });
}

/** POST /custom/documents/upload */
export async function uploadDocument(req, res) {
  assertCustomTenant(req);
  assertCanWrite(req);
  const file = req.file;
  if (!file) throw ApiError.badRequest("file is required");

  const workspaceId = req.workspace._id;
  const destDir = ensureCustomUploadDir(workspaceId);
  const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storedName = `${Date.now()}-${safeName}`;
  const destPath = path.join(destDir, storedName);

  if (file.path) {
    fs.renameSync(file.path, destPath);
  } else {
    throw ApiError.badRequest("Invalid upload");
  }

  const url = `/uploads/custom/${workspaceId}/${storedName}`;
  const body = req.body || {};
  const titleFromName = safeName.replace(/\.[^.]+$/, "") || "Uploaded file";
  const name = (body.name || "").trim() || titleFromName;
  const projectId = (body.projectId || "").trim() || null;

  const s = scope(req);
  const doc = await ProductivityDocument.create({
    ...s,
    name,
    kind: kindFromMime(file.mimetype),
    mimeType: file.mimetype,
    sizeBytes: file.size,
    url,
    currentVersion: 1,
    approvalStatus: "pending",
    projectId: projectId || null,
    uploadedBy: req.user._id,
  });

  await ProductivityFileVersion.create({
    ...s,
    documentId: doc._id,
    version: 1,
    name: doc.name,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    url,
    uploadedBy: req.user._id,
    approvalStatus: "pending",
  });

  await requestApproval({
    ...s,
    projectId: doc.projectId,
    entityType: "document",
    entityId: doc._id,
    requestedBy: req.user._id,
    title: doc.name,
  });

  await recordActivity({
    ...s,
    actorId: req.user._id,
    type: "file_uploaded",
    title: `File uploaded: ${doc.name}`,
    projectId: doc.projectId,
    entityType: "document",
    entityId: doc._id,
  });

  await notifyWorkspaceLeaders({
    ...s,
    type: "file_uploaded",
    title: `File uploaded: ${doc.name}`,
    linkView: "documents",
    excludeUserId: req.user._id,
  });

  const json = doc.toJSON();
  return res.status(201).json({ document: { ...json, id: String(json.id ?? doc._id) } });
}

/** GET /custom/widgets */
export async function listWidgets(req, res) {
  assertCustomTenant(req);
  const widgets = await ProductivityDashboardWidget.find({
    ...scope(req),
    userId: req.user._id,
  })
    .sort({ "layout.y": 1, "layout.x": 1 })
    .lean();
  return res.json({ widgets: widgets.map((w) => ({ ...w, id: String(w._id) })) });
}

/** PUT /custom/widgets */
export async function saveWidgets(req, res) {
  assertCustomTenant(req);
  assertCanWrite(req);
  const { widgets } = req.body;
  if (!Array.isArray(widgets)) throw ApiError.badRequest("widgets array required");

  await ProductivityDashboardWidget.deleteMany({
    ...scope(req),
    userId: req.user._id,
  });

  const created = await ProductivityDashboardWidget.insertMany(
    widgets.map((w) => ({
      ...scope(req),
      userId: req.user._id,
      widgetType: w.widgetType,
      title: w.title,
      layout: w.layout ?? { x: 0, y: 0, w: 1, h: 1 },
      config: w.config ?? {},
    }))
  );

  return res.json({
    widgets: created.map((w) => w.toJSON()),
  });
}

/** POST /custom/widgets — add one widget */
export async function addWidget(req, res) {
  assertCustomTenant(req);
  assertCanWrite(req);
  const { widgetType, title, layout } = req.body;
  if (!widgetType) throw ApiError.badRequest("widgetType required");

  const widget = await ProductivityDashboardWidget.create({
    ...scope(req),
    userId: req.user._id,
    widgetType,
    title,
    layout: layout ?? { x: 0, y: 0, w: 1, h: 1 },
  });
  return res.status(201).json({ widget: widget.toJSON() });
}
