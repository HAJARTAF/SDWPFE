import { ApiError } from "../utils/ApiError.js";
import { DesignProject } from "../models/DesignProject.js";
import { DesignList } from "../models/DesignList.js";
import { DesignTask } from "../models/DesignTask.js";
import { DesignAsset } from "../models/DesignAsset.js";
import { DesignCampaign } from "../models/DesignCampaign.js";
import { DesignContentPost } from "../models/DesignContentPost.js";
import { DesignRevision } from "../models/DesignRevision.js";
import { DesignSocialTask } from "../models/DesignSocialTask.js";
import {
  getDesignHub,
  getDesignBoard,
  moveDesignTask,
  resolveDesignPersona,
} from "../services/designAgencyService.js";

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

/** GET /design/hub */
export async function getHub(req, res) {
  assertDesignTenant(req);
  const hub = await getDesignHub(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req)
  );
  return res.json(hub);
}

/** GET /design/projects */
export async function listProjects(req, res) {
  assertDesignTenant(req);
  const hub = await getDesignHub(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req)
  );
  return res.json({ projects: hub.projects });
}

/** POST /design/projects */
export async function createProject(req, res) {
  assertDesignTenant(req);
  const persona = resolveDesignPersona(role(req));
  if (!["administrator", "project_manager"].includes(persona)) {
    throw ApiError.forbidden("Only administrators and project managers can create projects");
  }
  const { name, clientName, budget } = req.body;
  if (!name?.trim()) throw ApiError.badRequest("name is required");

  const project = await DesignProject.create({
    ...scope(req),
    name: name.trim(),
    clientName: clientName ?? "",
    budget: budget ?? 0,
    createdBy: req.user._id,
    memberIds: [req.user._id],
  });

  for (const def of [
    { name: "Brief", statusGroup: "todo", order: 0 },
    { name: "In Progress", statusGroup: "in_progress", order: 1 },
    { name: "Client Review", statusGroup: "review", order: 2 },
    { name: "Approved", statusGroup: "done", order: 3 },
  ]) {
    await DesignList.create({ ...scope(req), projectId: project._id, ...def });
  }

  return res.status(201).json({ project: project.toJSON() });
}

/** GET /design/projects/:projectId/board */
export async function getBoard(req, res) {
  assertDesignTenant(req);
  const board = await getDesignBoard(
    req.user.tenantId,
    req.workspace._id,
    req.params.projectId,
    role(req),
    req.user._id
  );
  if (!board) throw ApiError.notFound("Project not found");
  return res.json(board);
}

/** PATCH /design/tasks/:taskId/move */
export async function moveTask(req, res) {
  assertDesignTenant(req);
  const task = await moveDesignTask({
    ...scope(req),
    taskId: req.params.taskId,
    listId: req.body.listId,
    order: req.body.order,
    status: req.body.status,
  });
  if (!task) throw ApiError.notFound("Task not found");
  return res.json({ task });
}

/** GET /design/calendar */
export async function listCalendar(req, res) {
  assertDesignTenant(req);
  const hub = await getDesignHub(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req)
  );
  return res.json({ events: hub.events });
}

/** GET /design/assets */
export async function listAssets(req, res) {
  assertDesignTenant(req);
  const hub = await getDesignHub(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req)
  );
  return res.json({ assets: hub.assets });
}

/** GET /design/campaigns */
export async function listCampaigns(req, res) {
  assertDesignTenant(req);
  const hub = await getDesignHub(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req)
  );
  return res.json({ campaigns: hub.campaigns });
}

/** GET /design/posts */
export async function listPosts(req, res) {
  assertDesignTenant(req);
  const hub = await getDesignHub(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req)
  );
  return res.json({ posts: hub.posts });
}

/** GET /design/revisions */
export async function listRevisions(req, res) {
  assertDesignTenant(req);
  const hub = await getDesignHub(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    role(req)
  );
  return res.json({ revisions: hub.revisions });
}

/** PATCH /design/revisions/:id */
export async function updateRevision(req, res) {
  assertDesignTenant(req);
  const { status, feedback } = req.body;
  const rev = await DesignRevision.findOne({
    ...scope(req),
    _id: req.params.id,
  });
  if (!rev) throw ApiError.notFound("Revision not found");
  if (status) rev.status = status;
  if (feedback !== undefined) rev.feedback = feedback;
  await rev.save();
  return res.json({ revision: rev.toJSON() });
}

/** POST /design/posts */
export async function createPost(req, res) {
  assertDesignTenant(req);
  const { title, platform, scheduledAt, caption, contentType, campaignId, hashtags, notes } = req.body;
  if (!title?.trim() || !scheduledAt) throw ApiError.badRequest("title and scheduledAt required");
  const doc = await DesignContentPost.create({
    ...scope(req),
    title: title.trim(),
    platform: platform ?? "Instagram",
    scheduledAt: new Date(scheduledAt),
    caption: caption ?? "",
    contentType: contentType ?? "post",
    campaignId: campaignId || undefined,
    hashtags: Array.isArray(hashtags) ? hashtags : [],
    notes: notes ?? "",
    createdBy: req.user._id,
  });
  return res.status(201).json({ post: doc.toJSON() });
}

/** PATCH /design/posts/:id */
export async function updatePost(req, res) {
  assertDesignTenant(req);
  const post = await DesignContentPost.findOne({ ...scope(req), _id: req.params.id });
  if (!post) throw ApiError.notFound("Post not found");
  const fields = [
    "title", "caption", "platform", "contentType", "status", "workflowStatus",
    "approvalStatus", "notes", "scheduledAt", "priority", "assignedDesignerId", "adBudget", "hashtags",
  ];
  for (const f of fields) {
    if (req.body[f] !== undefined) post[f] = f === "scheduledAt" ? new Date(req.body[f]) : req.body[f];
  }
  if (req.body.attachments) post.attachments = req.body.attachments;
  if (req.body.hashtags) post.hashtags = req.body.hashtags;
  await post.save();
  return res.json({ post: post.toJSON() });
}

/** GET /design/social-tasks */
export async function listSocialTasks(req, res) {
  assertDesignTenant(req);
  const tasks = await DesignSocialTask.find({
    ...scope(req),
    $or: [{ assigneeId: req.user._id }, { createdBy: req.user._id }],
  })
    .sort({ updatedAt: -1 })
    .lean();
  return res.json({ tasks: tasks.map((t) => ({ ...t, id: String(t._id) })) });
}

/** POST /design/social-tasks */
export async function createSocialTask(req, res) {
  assertDesignTenant(req);
  const { title, description, dueDate, priority } = req.body;
  if (!title?.trim()) throw ApiError.badRequest("title is required");
  const task = await DesignSocialTask.create({
    ...scope(req),
    title: title.trim(),
    description: description ?? "",
    dueDate: dueDate ? new Date(dueDate) : undefined,
    priority: priority ?? "medium",
    assigneeId: req.user._id,
    createdBy: req.user._id,
  });
  return res.status(201).json({ task: task.toJSON() });
}

/** PATCH /design/social-tasks/:id */
export async function updateSocialTask(req, res) {
  assertDesignTenant(req);
  const task = await DesignSocialTask.findOne({
    ...scope(req),
    _id: req.params.id,
    $or: [{ assigneeId: req.user._id }, { createdBy: req.user._id }],
  });
  if (!task) throw ApiError.notFound("Task not found");
  if (req.body.title) task.title = req.body.title.trim();
  if (req.body.description !== undefined) task.description = req.body.description;
  if (req.body.status) task.status = req.body.status;
  if (req.body.priority) task.priority = req.body.priority;
  if (req.body.dueDate !== undefined) task.dueDate = req.body.dueDate ? new Date(req.body.dueDate) : null;
  await task.save();
  return res.json({ task: task.toJSON() });
}

/** POST /design/assets */
export async function createAsset(req, res) {
  assertDesignTenant(req);
  const { name, kind, projectId, category } = req.body;
  if (!name?.trim()) throw ApiError.badRequest("name is required");
  const doc = await DesignAsset.create({
    ...scope(req),
    name: name.trim(),
    kind: kind ?? "File",
    projectId: projectId || undefined,
    category: category ?? "social_media",
    uploadedBy: req.user._id,
  });
  return res.status(201).json({ asset: { ...doc.toJSON(), id: String(doc._id) } });
}
