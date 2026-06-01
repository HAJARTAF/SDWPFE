/**
 * Project Manager — project workspace (team, discussion, files, enriched review).
 */
import mongoose from "mongoose";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { User } from "../models/User.js";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import { DesignProject } from "../models/DesignProject.js";
import { DesignTask } from "../models/DesignTask.js";
import { DesignProjectComment } from "../models/DesignProjectComment.js";
import { DesignProjectActivity } from "../models/DesignProjectActivity.js";
import { DesignCreativeUpload } from "../models/DesignCreativeUpload.js";
import { DesignDeliverable } from "../models/DesignDeliverable.js";
import { DesignNotification } from "../models/DesignNotification.js";
import { resolveDesignPersona } from "./designAgencyService.js";
import { DesignProjectActivity as ActivityModel } from "../models/DesignProjectActivity.js";
import { getPmProjectReview } from "./designProjectManagerService.js";
import { listApprovals } from "./designApprovalService.js";
import { createDesignNotification, recordDesignActivity } from "./designSyncService.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

function mapId(doc) {
  if (!doc) return null;
  const raw = doc.toJSON ? doc.toJSON() : doc;
  const id = raw.id ?? raw._id;
  return { ...raw, id: id != null ? String(id) : undefined };
}

async function recordActivity(tenantId, workspaceId, actorId, payload) {
  return recordDesignActivity({ tenantId, workspaceId, actorId, ...payload });
}

async function notifyUser({ tenantId, workspaceId, userId, type, title, body, linkKind, linkId }) {
  return createDesignNotification({ tenantId, workspaceId, userId, type, title, body, linkKind, linkId });
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_ROOT = path.join(__dirname, "../../uploads/design");

const ONLINE_WINDOW_MS = 15 * 60 * 1000;

function nameOf(userById, memberById, id) {
  if (!id) return "Unassigned";
  const key = String(id);
  return userById[key]?.name ?? memberById[key]?.name ?? "Member";
}

function collectProjectMemberIds(project) {
  const ids = new Set();
  for (const id of [
    project.projectManagerId,
    project.marketingManagerId,
    project.socialMediaManagerId,
    ...(project.graphicDesignerIds ?? []),
    ...(project.copywriterIds ?? []),
    ...(project.editorIds ?? []),
    ...(project.memberIds ?? []),
    project.createdBy,
  ]) {
    if (id) ids.add(String(id));
  }
  return [...ids];
}

export async function ensureDesignProjectConversation(tenantId, workspaceId, projectId, userId) {
  const project = await DesignProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
    archived: false,
  });
  if (!project) return null;

  if (project.conversationId) {
    const existing = await Conversation.findById(project.conversationId);
    if (existing) return existing;
  }

  const participantIds = collectProjectMemberIds(project);
  if (userId) participantIds.push(String(userId));

  const conversation = await Conversation.create({
    tenantId,
    workspaceId,
    type: "group",
    channelKind: `design-project-${project._id}`,
    name: `${project.name} — Discussion`,
    participants: [...new Set(participantIds)].map((id) => new mongoose.Types.ObjectId(id)),
    linkedDesignProjectId: project._id,
    createdBy: userId,
  });

  project.conversationId = conversation._id;
  await project.save();

  await recordActivity(tenantId, workspaceId, userId, {
    projectId: project._id,
    type: "comment_added",
    title: "Project discussion channel created",
  });

  return conversation;
}

export async function buildTeamWorking(tenantId, workspaceId, project, tasks, members) {
  const memberIds = collectProjectMemberIds(project);
  const since = new Date(Date.now() - ONLINE_WINDOW_MS);

  const [users, recentActs] = await Promise.all([
    User.find({ _id: { $in: memberIds } }).select("name email").lean(),
    DesignProjectActivity.find({
      ...scope(tenantId, workspaceId),
      projectId: project._id,
      actorId: { $in: memberIds },
      createdAt: { $gte: since },
    })
      .select("actorId")
      .lean(),
  ]);

  const onlineSet = new Set(recentActs.map((a) => String(a.actorId)));
  const userById = Object.fromEntries(users.map((u) => [String(u._id), u]));
  const memberById = Object.fromEntries(members.map((m) => [m.userId, m]));

  const roster = [];

  const lastActs = await DesignProjectActivity.aggregate([
    {
      $match: {
        ...scope(tenantId, workspaceId),
        projectId: project._id,
        actorId: { $in: memberIds.map((id) => new mongoose.Types.ObjectId(id)) },
      },
    },
    { $sort: { createdAt: -1 } },
    { $group: { _id: "$actorId", lastAt: { $first: "$createdAt" }, lastTitle: { $first: "$title" } } },
  ]);
  const lastByActor = Object.fromEntries(
    lastActs.map((a) => [String(a._id), { lastAt: a.lastAt, lastTitle: a.lastTitle }])
  );

  const buildEntry = (userId, roleLabel) => {
    if (!userId) return null;
    const key = String(userId);
    const userTasks = tasks.filter(
      (t) =>
        (t.assigneeIds ?? []).some((aid) => String(aid) === key) || String(t.createdBy) === key
    );
    const activeTasks = userTasks.filter((t) => t.status !== "done");
    const done = userTasks.filter((t) => t.status === "done").length;
    const progress = userTasks.length > 0 ? Math.round((done / userTasks.length) * 100) : 0;
    const last = lastByActor[key];

    return {
      userId: key,
      name: nameOf(userById, memberById, userId),
      email: userById[key]?.email ?? "",
      role: roleLabel,
      persona: memberById[key]?.persona ?? "member",
      online: onlineSet.has(key),
      activeTaskTitle: activeTasks[0]?.title ?? null,
      activeTaskId: activeTasks[0]?._id ? String(activeTasks[0]._id) : null,
      lastActivityAt: last?.lastAt ?? null,
      lastActivityTitle: last?.lastTitle ?? null,
      progressPercent: progress,
      openTasks: activeTasks.length,
    };
  };

  if (project.projectManagerId) {
    const e = buildEntry(project.projectManagerId, "Project Manager");
    if (e) roster.push(e);
  }
  if (project.marketingManagerId) {
    const e = buildEntry(project.marketingManagerId, "Marketing Manager");
    if (e) roster.push(e);
  }
  if (project.socialMediaManagerId) {
    const e = buildEntry(project.socialMediaManagerId, "Social Media Manager");
    if (e) roster.push(e);
  }
  for (const did of project.graphicDesignerIds ?? []) {
    const e = buildEntry(did, "Graphic Designer");
    if (e) roster.push(e);
  }
  for (const mid of project.memberIds ?? []) {
    const key = String(mid);
    if (roster.some((r) => r.userId === key)) continue;
    const e = buildEntry(mid, "Contributor");
    if (e) roster.push(e);
  }

  return roster;
}

export async function listProjectDiscussion(tenantId, workspaceId, projectId, userId) {
  const conversation = await ensureDesignProjectConversation(
    tenantId,
    workspaceId,
    projectId,
    userId
  );
  if (!conversation) return null;

  const messages = await Message.find({
    conversationId: conversation._id,
    deletedAt: null,
  })
    .sort({ pinned: -1, createdAt: 1 })
    .limit(300)
    .lean();

  const senderIds = [...new Set(messages.map((m) => String(m.senderId)))];
  const users = await User.find({ _id: { $in: senderIds } }).select("name email").lean();
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));

  return {
    conversation: mapId(conversation),
    messages: messages.map((m) => ({
      ...mapId(m),
      senderName: byId[String(m.senderId)]?.name ?? "Member",
      senderEmail: byId[String(m.senderId)]?.email ?? "",
    })),
  };
}

export async function sendProjectDiscussionMessage(
  tenantId,
  workspaceId,
  projectId,
  userId,
  body
) {
  const conversation = await ensureDesignProjectConversation(
    tenantId,
    workspaceId,
    projectId,
    userId
  );
  if (!conversation) return null;

  const content = body.content?.trim() ?? "";
  const attachments = body.attachments ?? [];
  if (!content && !attachments.length) return null;

  const mentionedUserIds = (body.mentionedUserIds ?? [])
    .map((id) => new mongoose.Types.ObjectId(id))
    .filter((id) => mongoose.Types.ObjectId.isValid(id));

  const message = await Message.create({
    tenantId,
    conversationId: conversation._id,
    senderId: userId,
    content,
    attachments,
    parentMessageId: body.parentMessageId || undefined,
    mentionedUserIds,
    readBy: [userId],
  });

  conversation.lastMessageAt = message.createdAt;
  conversation.lastMessagePreview = (content || `[${attachments.length} file(s)]`).slice(0, 140);
  await conversation.save();

  await recordActivity(tenantId, workspaceId, userId, {
    projectId,
    type: "comment_added",
    title: "Project discussion message",
    body: content.slice(0, 120),
  });

  for (const uid of mentionedUserIds) {
    await notifyUser({
      tenantId,
      workspaceId,
      userId: uid,
      type: "message",
      title: "Mentioned in project discussion",
      body: content.slice(0, 80),
      linkKind: "project",
      linkId: String(projectId),
    });
  }

  const sender = await User.findById(userId).select("name email").lean();
  return {
    ...mapId(message),
    senderName: sender?.name ?? "Member",
  };
}

export async function pinProjectDiscussionMessage(
  tenantId,
  workspaceId,
  projectId,
  userId,
  messageId,
  pinned
) {
  const project = await DesignProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
  });
  if (!project?.conversationId) return null;

  const message = await Message.findOne({
    _id: messageId,
    conversationId: project.conversationId,
    deletedAt: null,
  });
  if (!message) return null;

  message.pinned = Boolean(pinned);
  message.pinnedBy = pinned ? userId : null;
  await message.save();
  return mapId(message);
}

export async function deleteProjectDiscussionMessage(
  tenantId,
  workspaceId,
  projectId,
  userId,
  messageId
) {
  const project = await DesignProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
  });
  if (!project?.conversationId) return false;

  const message = await Message.findOne({
    _id: messageId,
    conversationId: project.conversationId,
  });
  if (!message) return false;

  message.deletedAt = new Date();
  message.content = "[removed]";
  await message.save();

  await recordActivity(tenantId, workspaceId, userId, {
    projectId,
    type: "comment_added",
    title: "Discussion message removed by PM",
  });
  return true;
}

export async function listProjectFiles(tenantId, workspaceId, projectId) {
  const s = { ...scope(tenantId, workspaceId), projectId };
  const [uploads, deliverables, comments] = await Promise.all([
    DesignCreativeUpload.find(s).sort({ updatedAt: -1 }).lean(),
    DesignDeliverable.find(s).sort({ updatedAt: -1 }).lean(),
    DesignProjectComment.find({ ...scope(tenantId, workspaceId), projectId }).lean(),
  ]);

  const uploaderIds = new Set();
  for (const u of uploads) if (u.uploadedBy) uploaderIds.add(String(u.uploadedBy));
  for (const d of deliverables) if (d.uploadedBy) uploaderIds.add(String(d.uploadedBy));

  const users = await User.find({ _id: { $in: [...uploaderIds] } }).select("name").lean();
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u.name]));

  const commentCount = (id, kind) =>
    comments.filter((c) =>
      kind === "upload" ? String(c.uploadId) === String(id) : String(c.deliverableId) === String(id)
    ).length;

  const files = [
    ...uploads.map((u) => ({
      id: String(u._id),
      kind: "upload",
      title: u.title,
      fileName: u.fileName,
      fileUrl: u.fileUrl,
      mimeType: u.mimeType,
      fileSize: u.fileSize,
      category: u.category,
      status: u.status,
      approvalStatus: u.status,
      uploadedBy: u.uploadedBy ? String(u.uploadedBy) : null,
      uploadedByName: byId[String(u.uploadedBy)] ?? "Member",
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      versions: u.versions ?? [],
      currentVersion: u.currentVersion,
      taskId: u.taskId ? String(u.taskId) : null,
      commentCount: commentCount(u._id, "upload"),
    })),
    ...deliverables.map((d) => ({
      id: String(d._id),
      kind: "deliverable",
      title: d.title,
      fileName: d.title,
      fileUrl: d.fileUrl,
      mimeType: "",
      fileSize: 0,
      category: d.kind ?? "other",
      status: d.approvalStatus ?? "draft",
      approvalStatus: d.approvalStatus ?? "draft",
      uploadedBy: d.uploadedBy ? String(d.uploadedBy) : null,
      uploadedByName: byId[String(d.uploadedBy)] ?? "Member",
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
      versions: [],
      currentVersion: 1,
      taskId: null,
      commentCount: commentCount(d._id, "deliverable"),
    })),
  ].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  return files;
}

export async function registerProjectFileUpload(
  tenantId,
  workspaceId,
  projectId,
  userId,
  fileMeta,
  workspaceRole
) {
  const doc = await DesignCreativeUpload.create({
    ...scope(tenantId, workspaceId),
    projectId,
    taskId: fileMeta.taskId,
    title: fileMeta.title?.trim() || fileMeta.fileName || "Upload",
    fileName: fileMeta.fileName ?? "",
    fileUrl: fileMeta.fileUrl ?? "",
    mimeType: fileMeta.mimeType ?? "",
    fileSize: fileMeta.fileSize ?? 0,
    category: fileMeta.category ?? "general",
    status: fileMeta.status ?? "submitted",
    uploadedBy: userId,
    versions: [
      {
        version: 1,
        label: "V1",
        fileName: fileMeta.fileName ?? "",
        fileUrl: fileMeta.fileUrl ?? "",
        mimeType: fileMeta.mimeType ?? "",
        fileSize: fileMeta.fileSize ?? 0,
        uploadedBy: userId,
      },
    ],
    currentVersion: 1,
  });

  await recordActivity(tenantId, workspaceId, userId, {
    projectId,
    taskId: fileMeta.taskId,
    type: "file_uploaded",
    title: `File uploaded: ${doc.title}`,
  });

  const { createSubmission } = await import("./designApprovalService.js");
  try {
    await createSubmission(tenantId, workspaceId, userId, workspaceRole ?? "owner", {
      projectId,
      taskId: fileMeta.taskId,
      subjectType: "upload",
      title: doc.title,
      description: fileMeta.note ?? "",
      files: [{ name: doc.fileName, url: doc.fileUrl, mimeType: doc.mimeType }],
      linkedIds: { uploadId: String(doc._id) },
    });
  } catch {
    /* approval queue optional */
  }

  return mapId(doc);
}

export function saveDesignUploadToDisk(file) {
  if (!fs.existsSync(UPLOAD_ROOT)) {
    fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  }
  const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const dest = path.join(UPLOAD_ROOT, safeName);
  fs.renameSync(file.path, dest);
  return `/uploads/design/${safeName}`;
}

export async function addProjectFileComment(tenantId, workspaceId, userId, body) {
  const comment = await DesignProjectComment.create({
    ...scope(tenantId, workspaceId),
    projectId: body.projectId,
    taskId: body.taskId,
    deliverableId: body.deliverableId,
    uploadId: body.uploadId,
    authorId: userId,
    body: body.body.trim(),
    context: body.uploadId ? "deliverable" : "project",
  });

  await recordActivity(tenantId, workspaceId, userId, {
    projectId: body.projectId,
    type: "comment_added",
    title: "File comment added",
    body: body.body.slice(0, 120),
  });

  const author = await User.findById(userId).select("name").lean();
  return { ...mapId(comment), authorName: author?.name ?? "Member" };
}

/** Full workspace payload for PM project overview. */
export async function getPmProjectWorkspace(tenantId, workspaceId, projectId, userId, workspaceRole) {
  const review = await getPmProjectReview(tenantId, workspaceId, projectId);
  if (!review) return null;

  const projectDoc = await DesignProject.findById(projectId).lean();
  const tasksRaw = await DesignTask.find({ ...scope(tenantId, workspaceId), projectId }).lean();

  const [teamWorking, discussion, files, approvalsData] = await Promise.all([
    buildTeamWorking(tenantId, workspaceId, projectDoc, tasksRaw, review.members),
    listProjectDiscussion(tenantId, workspaceId, projectId, userId),
    listProjectFiles(tenantId, workspaceId, projectId),
    listApprovals(tenantId, workspaceId, userId, workspaceRole, { projectId: String(projectId) }),
  ]);

  const commentCounts = await DesignProjectComment.aggregate([
    { $match: { ...scope(tenantId, workspaceId), projectId: new mongoose.Types.ObjectId(projectId) } },
    { $group: { _id: "$taskId", count: { $sum: 1 } } },
  ]);
  const countByTask = Object.fromEntries(
    commentCounts.map((c) => [String(c._id), c.count])
  );

  const taskActivities = await DesignProjectActivity.find({
    ...scope(tenantId, workspaceId),
    projectId,
    taskId: { $ne: null },
  })
    .sort({ createdAt: -1 })
    .lean();

  const actsByTask = {};
  for (const a of taskActivities) {
    const key = String(a.taskId);
    if (!actsByTask[key]) actsByTask[key] = [];
    const mapped = mapId(a);
    const members = review.members ?? [];
    const actorName =
      members.find((m) => m.userId === String(a.actorId))?.name ?? "Member";
    actsByTask[key].push({ ...mapped, actorName });
  }

  const enrichTask = (t) => ({
    ...t,
    commentCount: countByTask[t.id] ?? 0,
    activityHistory: actsByTask[t.id] ?? [],
  });

  const tasks = review.tasks.map(enrichTask);
  const tasksByRole = {};
  for (const [key, group] of Object.entries(review.tasksByRole)) {
    tasksByRole[key] = {
      ...group,
      tasks: group.tasks.map(enrichTask),
    };
  }

  return {
    ...review,
    tasks,
    tasksByRole,
    teamWorking,
    discussion,
    files,
    approvals: approvalsData.approvals,
    approvalCounts: approvalsData.counts,
  };
}
