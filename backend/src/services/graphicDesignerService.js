import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { DesignProject } from "../models/DesignProject.js";
import { DesignList } from "../models/DesignList.js";
import { DesignTask } from "../models/DesignTask.js";
import { DesignAsset } from "../models/DesignAsset.js";
import { DesignRevision } from "../models/DesignRevision.js";
import { DesignCalendarEvent } from "../models/DesignCalendarEvent.js";
import { DesignCreativeRequest } from "../models/DesignCreativeRequest.js";
import { DesignCreativeUpload } from "../models/DesignCreativeUpload.js";
import { DesignFeedbackComment } from "../models/DesignFeedbackComment.js";
import { DesignDesignerApproval } from "../models/DesignDesignerApproval.js";
import { DesignNotification } from "../models/DesignNotification.js";
import { DesignCampaign } from "../models/DesignCampaign.js";
import { notifyWorkspaceRoles, recordDesignActivity } from "./designSyncService.js";

const TASK_CATEGORY_LABELS = {
  instagram_post: "Instagram Post Design",
  reel_cover: "Reel Cover",
  story: "Story Design",
  flyer: "Flyer Design",
  branding: "Branding Assets",
  ad_banner: "Advertisement Banner",
  logo: "Logo Design",
  event_visual: "Event Visual",
  mockup: "Product Mockup",
  general: "General Design",
};

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

function mapKanbanToWorkflow(task) {
  if (task.status === "blocked") return "blocked";
  if (task.workflowStatus) return task.workflowStatus;
  switch (task.status) {
    case "in_progress":
      return "in_progress";
    case "review":
      return "waiting_feedback";
    case "done":
      return "completed";
    default:
      return "pending";
  }
}

async function loadUserNames(userIds) {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  if (!ids.length) return {};
  const users = await User.find({ _id: { $in: ids } }).select("name email").lean();
  return Object.fromEntries(users.map((u) => [String(u._id), u.name ?? u.email ?? "User"]));
}

function enrichTask(task, nameById, projectsById, campaignsById) {
  const project = projectsById.get(String(task.projectId));
  const campaign = task.campaignId ? campaignsById.get(String(task.campaignId)) : null;
  return {
    ...task,
    id: String(task._id),
    projectId: String(task.projectId),
    projectName: project?.name ?? "Project",
    campaignName: campaign?.name ?? null,
    workflowStatus: mapKanbanToWorkflow(task),
    categoryLabel: TASK_CATEGORY_LABELS[task.taskCategory] ?? task.title,
    assignedByName: task.assignedBy ? nameById[String(task.assignedBy)] : null,
    assigneeNames: (task.assigneeIds ?? []).map((id) => nameById[String(id)]).filter(Boolean),
  };
}

export async function ensureGraphicDesignerSeed({ tenantId, workspaceId, userId }) {
  // NO-OP: foundation layer uses real MongoDB data only.
  void tenantId;
  void workspaceId;
  void userId;
  return;

  const existing = await DesignCreativeUpload.countDocuments({ ...scope(tenantId, workspaceId) });
  if (existing > 0) return;

  const project = await DesignProject.findOne({ ...scope(tenantId, workspaceId) }).sort({ createdAt: 1 });
  if (!project) return;

  const todoList = await DesignList.findOne({
    ...scope(tenantId, workspaceId),
    projectId: project._id,
    statusGroup: "todo",
  });
  const progList = await DesignList.findOne({
    ...scope(tenantId, workspaceId),
    projectId: project._id,
    statusGroup: "in_progress",
  });

  const inTwoDays = new Date();
  inTwoDays.setDate(inTwoDays.getDate() + 2);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  const campaign = await DesignCampaign.findOne({ ...scope(tenantId, workspaceId) }).sort({ createdAt: 1 });

  const tasks = await DesignTask.insertMany([
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      listId: todoList?._id ?? progList?._id,
      title: "Instagram carousel — Summer Launch",
      description: "3-slide carousel for product launch. Brand colors + CTA.",
      status: "todo",
      taskType: "design",
      taskCategory: "instagram_post",
      workflowStatus: "pending",
      priority: "urgent",
      dueDate: tomorrow,
      platform: "Instagram",
      dimensions: "1080×1080",
      source: "social_media",
      campaignId: campaign?._id,
      assigneeIds: [userId],
      assignedBy: userId,
      createdBy: userId,
      references: ["https://brand.example/ref-pack"],
      order: 10,
    },
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      listId: progList?._id ?? todoList?._id,
      title: "Reel cover — product teaser",
      description: "Vertical cover with logo lockup and gradient overlay.",
      status: "in_progress",
      taskType: "design",
      taskCategory: "reel_cover",
      workflowStatus: "in_progress",
      priority: "high",
      dueDate: inTwoDays,
      platform: "Instagram",
      dimensions: "1080×1920",
      source: "marketing",
      campaignId: campaign?._id,
      assigneeIds: [userId],
      assignedBy: userId,
      createdBy: userId,
      order: 11,
    },
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      listId: progList?._id ?? todoList?._id,
      title: "Event flyer — launch party",
      description: "Print-ready A4 flyer for venue activation.",
      status: "in_progress",
      taskType: "design",
      taskCategory: "flyer",
      workflowStatus: "revision_required",
      priority: "medium",
      dueDate: inTwoDays,
      platform: "Print",
      dimensions: "A4 300dpi",
      source: "project_manager",
      assigneeIds: [userId],
      assignedBy: userId,
      createdBy: userId,
      order: 12,
    },
  ]);

  const upload1 = await DesignCreativeUpload.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    taskId: tasks[1]._id,
    title: "Reel cover draft",
    fileName: "reel-cover-v2.png",
    fileUrl: "/creative/reel-cover-v2.png",
    mimeType: "image/png",
    fileSize: 2400000,
    category: "social_media",
    tags: ["reel", "summer"],
    currentVersion: 2,
    versions: [
      { version: 1, label: "V1", fileName: "reel-cover-v1.png", fileUrl: "/creative/reel-cover-v1.png", mimeType: "image/png", uploadedBy: userId },
      { version: 2, label: "V2", fileName: "reel-cover-v2.png", fileUrl: "/creative/reel-cover-v2.png", mimeType: "image/png", uploadedBy: userId },
    ],
    status: "in_review",
    uploadedBy: userId,
  });

  await DesignAsset.insertMany([
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      name: "logo-primary.svg",
      kind: "SVG",
      mimeType: "image/svg+xml",
      category: "branding",
      tags: ["logo", "brand"],
      folder: "Brand Kit",
      version: 1,
      uploadedBy: userId,
      previewUrl: "/creative/logo-primary.svg",
    },
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      name: "instagram-template.psd",
      kind: "PSD",
      mimeType: "application/photoshop",
      category: "social_media",
      tags: ["template"],
      folder: "Templates",
      version: 2,
      uploadedBy: userId,
    },
  ]);

  const revision = await DesignRevision.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    taskId: tasks[2]._id,
    uploadId: upload1._id,
    title: "Flyer layout — round 2",
    status: "needs_revision",
    feedback: "Adjust headline hierarchy and increase logo size.",
    assigneeId: userId,
    dueDate: inTwoDays,
    requestedBy: userId,
  });

  await DesignFeedbackComment.insertMany([
    {
      tenantId,
      workspaceId,
      revisionId: revision._id,
      taskId: tasks[2]._id,
      authorId: userId,
      body: "Please align CTA button with brand grid.",
      changeRequest: "Move CTA 24px left; use primary blue.",
      approvalStatus: "needs_revision",
    },
    {
      tenantId,
      workspaceId,
      revisionId: revision._id,
      taskId: tasks[2]._id,
      authorId: userId,
      body: "Typography looks great on slide 2.",
      approvalStatus: "comment",
    },
  ]);

  await DesignDesignerApproval.insertMany([
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      taskId: tasks[1]._id,
      uploadId: upload1._id,
      title: "Reel cover — final review",
      submittedBy: userId,
      reviewerRole: "social_media",
      status: "pending",
    },
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      taskId: tasks[0]._id,
      title: "Carousel concepts approval",
      submittedBy: userId,
      reviewerRole: "marketing",
      status: "revision_needed",
      notes: "Awaiting slide 3 headline update",
    },
  ]);

  await DesignNotification.insertMany([
    {
      tenantId,
      workspaceId,
      userId,
      type: "task_assigned",
      title: "New design task",
      body: "Instagram carousel — Summer Launch assigned to you",
      readAt: null,
    },
    {
      tenantId,
      workspaceId,
      userId,
      type: "revision_request",
      title: "Revision requested",
      body: "Flyer layout — round 2 needs changes",
      readAt: null,
    },
  ]);
}

export async function getGraphicDesignerHub(tenantId, workspaceId, userId) {
  await ensureGraphicDesignerSeed({ tenantId, workspaceId, userId });
  const s = scope(tenantId, workspaceId);
  const uid = String(userId);
  const now = new Date();
  const monthAhead = new Date(now);
  monthAhead.setDate(monthAhead.getDate() + 60);

  const [
    projects,
    tasks,
    creativeRequests,
    uploads,
    assets,
    revisions,
    comments,
    approvals,
    events,
    notifications,
    campaigns,
    teamAccesses,
  ] = await Promise.all([
    DesignProject.find({ ...s, archived: false }).sort({ updatedAt: -1 }).lean(),
    DesignTask.find(s).lean(),
    DesignCreativeRequest.find({ ...s, assignedDesignerId: userId }).lean(),
    DesignCreativeUpload.find(s).sort({ updatedAt: -1 }).limit(50).lean(),
    DesignAsset.find(s).sort({ updatedAt: -1 }).limit(80).lean(),
    DesignRevision.find(s).sort({ updatedAt: -1 }).lean(),
    DesignFeedbackComment.find(s).sort({ createdAt: -1 }).limit(100).lean(),
    DesignDesignerApproval.find(s).sort({ updatedAt: -1 }).lean(),
    DesignCalendarEvent.find({
      ...s,
      startAt: { $gte: now, $lte: monthAhead },
      $or: [{ audience: "all" }, { audience: "designer" }, { audience: "marketing" }],
    })
      .sort({ startAt: 1 })
      .lean(),
    DesignNotification.find({ ...s, userId }).sort({ createdAt: -1 }).limit(30).lean(),
    DesignCampaign.find(s).select("name status deadline launchDate endDate").lean(),
    UserWorkspaceAccess.find({ tenantId, workspaceId }).select("userId workspaceRole").lean(),
  ]);

  const memberProjects = projects.filter(
    (p) => !p.memberIds?.length || p.memberIds.map(String).includes(uid)
  );
  const projectIds = new Set(memberProjects.map((p) => String(p._id)));
  const projectsById = new Map(memberProjects.map((p) => [String(p._id), p]));
  const campaignsById = new Map(campaigns.map((c) => [String(c._id), c]));

  const designerTasks = tasks.filter(
    (t) =>
      projectIds.has(String(t.projectId)) &&
      t.taskType === "design" &&
      (!t.assigneeIds?.length || t.assigneeIds.map(String).includes(uid))
  );

  const userIds = [
    uid,
    ...designerTasks.flatMap((t) => [t.createdBy, t.assignedBy, ...(t.assigneeIds ?? [])]),
    ...revisions.flatMap((r) => [r.requestedBy, r.assigneeId]),
    ...comments.map((c) => c.authorId),
    ...approvals.flatMap((a) => [a.submittedBy, a.reviewedBy]),
    ...uploads.map((u) => u.uploadedBy),
  ];
  const nameById = await loadUserNames(userIds);
  const roleByUser = Object.fromEntries(teamAccesses.map((a) => [String(a.userId), a.workspaceRole]));

  function feedbackSourceLabel(role) {
    if (role === "manager") return "PM";
    if (role === "student") return "Marketing";
    if (role === "teacher") return "Social Media";
    if (role === "viewer") return "Client";
    return "Team";
  }

  const enrichedTasks = designerTasks.map((t) => enrichTask(t, nameById, projectsById, campaignsById));

  const pendingRevisions = revisions.filter((r) =>
    ["pending", "in_review", "needs_revision", "minor_changes"].includes(r.status)
  );
  const pendingApprovals = approvals.filter((a) => a.status === "pending" || a.status === "revision_needed");
  const urgentDeadlines = enrichedTasks.filter(
    (t) => t.dueDate && new Date(t.dueDate) <= new Date(Date.now() + 3 * 86400000) && t.workflowStatus !== "completed"
  );

  const commentsByRevision = comments.reduce((acc, c) => {
    const key = String(c.revisionId);
    if (!acc[key]) acc[key] = [];
    acc[key].push({
      ...c,
      id: String(c._id),
      authorName: nameById[String(c.authorId)] ?? "Reviewer",
    });
    return acc;
  }, {});

  return {
    role: "graphic_designer",
    meta: { dataSource: "mongodb", description: "Creative workspace synced with SM, Marketing & PM" },
    stats: {
      assignedTasks: enrichedTasks.filter((t) => t.workflowStatus !== "completed").length,
      urgentDeadlines: urgentDeadlines.length,
      pendingRevisions: pendingRevisions.length,
      pendingApprovals: pendingApprovals.length,
      recentUploads: uploads.length,
      unreadNotifications: notifications.filter((n) => !n.readAt).length,
      activeProjects: memberProjects.filter((p) => p.status === "active").length,
    },
    widgets: {
      assignedTasks: enrichedTasks.slice(0, 8),
      upcomingDeadlines: enrichedTasks
        .filter((t) => t.dueDate)
        .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
        .slice(0, 6),
      revisionRequests: pendingRevisions.slice(0, 6).map((r) => ({
        ...r,
        id: String(r._id),
        commentCount: (commentsByRevision[String(r._id)] ?? []).length,
      })),
      pendingApprovals: pendingApprovals.slice(0, 6).map((a) => ({
        ...a,
        id: String(a._id),
        submittedByName: nameById[String(a.submittedBy)],
      })),
      recentUploads: uploads.slice(0, 6).map((u) => ({
        ...u,
        id: String(u._id),
        uploadedByName: nameById[String(u.uploadedBy)],
      })),
      teamActivity: [
        ...uploads.slice(0, 3).map((u) => ({
          type: "upload",
          title: u.title,
          at: u.updatedAt,
          by: nameById[String(u.uploadedBy)],
        })),
        ...comments.slice(0, 2).map((c) => ({
          type: "feedback",
          title: c.body.slice(0, 60),
          at: c.createdAt,
          by: nameById[String(c.authorId)],
        })),
      ],
      notifications: notifications.map((n) => ({ ...n, id: String(n._id) })),
    },
    tasks: enrichedTasks,
    creativeRequests: creativeRequests.map((r) => ({ ...r, id: String(r._id) })),
    uploads: uploads.map((u) => ({
      ...u,
      id: String(u._id),
      uploadedByName: nameById[String(u.uploadedBy)],
    })),
    assets: assets.map((a) => ({ ...a, id: String(a._id) })),
    revisions: revisions.map((r) => ({
      ...r,
      id: String(r._id),
      comments: commentsByRevision[String(r._id)] ?? [],
    })),
    approvals: approvals.map((a) => ({
      ...a,
      id: String(a._id),
      submittedByName: nameById[String(a.submittedBy)],
    })),
    projects: memberProjects.map((p) => ({
      ...p,
      id: String(p._id),
      taskCount: designerTasks.filter((t) => String(t.projectId) === String(p._id)).length,
      uploadCount: uploads.filter((u) => String(u.projectId) === String(p._id)).length,
    })),
    events: events
      .filter((e) => !e.projectId || projectIds.has(String(e.projectId)))
      .map((e) => ({ ...e, id: String(e._id), kind: "event" })),
    calendarItems: [
      ...events
        .filter((e) => !e.projectId || projectIds.has(String(e.projectId)))
        .map((e) => ({
          id: String(e._id),
          kind: "meeting",
          title: e.title,
          startAt: e.startAt,
          eventType: e.eventType ?? "meeting",
        })),
      ...campaigns
        .filter((c) => c.deadline || c.launchDate || c.endDate)
        .map((c) => ({
          id: `campaign-${c._id}`,
          kind: "campaign",
          title: `Campaign · ${c.name}`,
          startAt: c.deadline ?? c.launchDate ?? c.endDate,
          eventType: "campaign",
          status: c.status,
        })),
      ...designerTasks
        .filter((t) => t.dueDate)
        .map((t) => ({
          id: `task-${t._id}`,
          kind: "task",
          title: t.title,
          startAt: t.dueDate,
          eventType: "deadline",
          workflowStatus: mapKanbanToWorkflow(t),
        })),
    ].sort((a, b) => new Date(a.startAt) - new Date(b.startAt)),
    feedbackFeed: comments.map((c) => ({
      id: String(c._id),
      body: c.body,
      highlightNote: c.highlightNote ?? "",
      changeRequest: c.changeRequest ?? "",
      approvalStatus: c.approvalStatus ?? "comment",
      authorName: nameById[String(c.authorId)] ?? "Reviewer",
      authorRole: roleByUser[String(c.authorId)] ?? "",
      sourceLabel: feedbackSourceLabel(roleByUser[String(c.authorId)]),
      taskId: c.taskId ? String(c.taskId) : undefined,
      revisionId: c.revisionId ? String(c.revisionId) : undefined,
      uploadId: c.uploadId ? String(c.uploadId) : undefined,
      createdAt: c.createdAt,
    })),
    taskComments: comments
      .filter((c) => c.taskId)
      .map((c) => ({
        id: String(c._id),
        taskId: String(c.taskId),
        body: c.body,
        authorName: nameById[String(c.authorId)] ?? "User",
        sourceLabel: feedbackSourceLabel(roleByUser[String(c.authorId)]),
        createdAt: c.createdAt,
      })),
    notifications: notifications.map((n) => ({ ...n, id: String(n._id) })),
    taskCategoryLabels: TASK_CATEGORY_LABELS,
    acceptedMimeTypes: [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/svg+xml",
      "video/mp4",
      "video/quicktime",
      "application/pdf",
      "application/zip",
      "application/x-zip-compressed",
      "image/vnd.adobe.photoshop",
      "application/postscript",
      "application/illustrator",
    ],
  };
}

export async function updateDesignerTask(tenantId, workspaceId, userId, taskId, body) {
  const task = await DesignTask.findOne({ ...scope(tenantId, workspaceId), _id: taskId, taskType: "design" });
  if (!task) return null;
  if (body.workflowStatus) {
    task.workflowStatus = body.workflowStatus;
    if (body.workflowStatus === "in_progress") task.status = "in_progress";
    if (body.workflowStatus === "waiting_feedback" || body.workflowStatus === "revision_required")
      task.status = "review";
    if (body.workflowStatus === "completed" || body.workflowStatus === "approved") {
      task.status = "done";
      task.completedAt = new Date();
    }
    if (body.workflowStatus === "pending") task.status = "todo";
    if (body.workflowStatus === "blocked") task.status = "blocked";
  }
  if (body.blocked === true || body.workflowStatus === "blocked") {
    task.status = "blocked";
    task.workflowStatus = "blocked";
    if (body.blockReason?.trim()) {
      const stamp = `[Blocked ${new Date().toISOString().slice(0, 10)}] ${body.blockReason.trim()}`;
      task.notes = task.notes ? `${task.notes}\n${stamp}` : stamp;
    }
  }
  if (body.unblock === true) {
    task.status = "in_progress";
    task.workflowStatus = "in_progress";
  }
  if (body.accept === true && task.workflowStatus === "pending") {
    task.workflowStatus = "in_progress";
    task.status = "in_progress";
  }
  if (body.notes !== undefined) task.notes = body.notes;
  if (body.priority) task.priority = body.priority;
  await task.save();

  if (body.workflowStatus === "waiting_feedback" || body.workflowStatus === "completed") {
    await notifyWorkspaceRoles(
      {
        tenantId,
        workspaceId,
        type: "task_updated",
        title: `Design task: ${task.title}`,
        body: `Status → ${task.workflowStatus}`,
        linkKind: "design-tasks",
        linkId: String(task._id),
      },
      ["manager"]
    );
  }

  return task.toJSON();
}

export async function addDesignerTaskComment(tenantId, workspaceId, userId, taskId, body) {
  const task = await DesignTask.findOne({ ...scope(tenantId, workspaceId), _id: taskId, taskType: "design" });
  if (!task) return null;
  if (!body?.body?.trim()) {
    const err = new Error("body required");
    err.status = 400;
    throw err;
  }
  const comment = await DesignFeedbackComment.create({
    tenantId,
    workspaceId,
    taskId,
    authorId: userId,
    body: body.body.trim(),
    approvalStatus: body.approvalStatus ?? "comment",
  });
  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId: task.projectId,
    taskId: task._id,
    type: "task_comment",
    title: `Comment on "${task.title}"`,
    body: body.body.trim(),
    metadata: { taskId: String(task._id) },
  });
  await notifyWorkspaceRoles(
    {
      tenantId,
      workspaceId,
      type: "task_comment",
      title: "Designer commented on task",
      body: task.title,
      linkKind: "design-tasks",
      linkId: String(task._id),
    },
    ["manager", "student"]
  );
  return { ...comment.toJSON(), id: String(comment._id) };
}

export async function createDesignerUpload(tenantId, workspaceId, userId, body) {
  const version = {
    version: 1,
    label: body.versionLabel ?? "V1",
    fileName: body.fileName ?? body.title,
    fileUrl: body.fileUrl ?? "",
    mimeType: body.mimeType ?? "",
    fileSize: body.fileSize ?? 0,
    uploadedBy: userId,
  };
  const upload = await DesignCreativeUpload.create({
    tenantId,
    workspaceId,
    projectId: body.projectId,
    taskId: body.taskId,
    revisionId: body.revisionId,
    title: body.title,
    fileName: body.fileName ?? body.title,
    fileUrl: body.fileUrl ?? "",
    mimeType: body.mimeType ?? "application/octet-stream",
    fileSize: body.fileSize ?? 0,
    category: body.category ?? "general",
    tags: body.tags ?? [],
    versions: [version],
    currentVersion: 1,
    status: body.status ?? "draft",
    uploadedBy: userId,
  });

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId: body.projectId,
    taskId: body.taskId,
    type: "asset_uploaded",
    title: `Upload "${upload.title}" created`,
    body: "",
    metadata: { uploadId: String(upload._id), version: 1, category: upload.category },
  });

  if (body.taskId) {
    await DesignTask.updateOne(
      { _id: body.taskId },
      { $set: { workflowStatus: body.submit ? "waiting_feedback" : "in_progress", status: body.submit ? "review" : "in_progress" } }
    );
  }

  if (body.syncAsset) {
    await DesignAsset.create({
      tenantId,
      workspaceId,
      projectId: body.projectId,
      taskId: body.taskId,
      uploadId: upload._id,
      name: upload.fileName,
      kind: (body.mimeType ?? "").split("/")[1]?.toUpperCase() ?? "File",
      mimeType: upload.mimeType,
      category: upload.category,
      tags: upload.tags,
      version: 1,
      uploadedBy: userId,
      previewUrl: upload.fileUrl,
    });
  }

  if (body.submit) {
    await notifyWorkspaceRoles(
      {
        tenantId,
        workspaceId,
        type: "approval_requested",
        title: "New upload submitted",
        body: upload.title,
        linkKind: "upload",
        linkId: String(upload._id),
      },
      ["owner", "admin", "manager"]
    );
  }

  return upload.toJSON();
}

export async function addUploadVersion(tenantId, workspaceId, userId, uploadId, body) {
  const upload = await DesignCreativeUpload.findOne({ ...scope(tenantId, workspaceId), _id: uploadId });
  if (!upload) return null;
  const next = (upload.currentVersion ?? 1) + 1;
  upload.versions.push({
    version: next,
    label: body.label ?? `V${next}`,
    fileName: body.fileName ?? upload.fileName,
    fileUrl: body.fileUrl ?? upload.fileUrl,
    mimeType: body.mimeType ?? upload.mimeType,
    fileSize: body.fileSize ?? 0,
    uploadedBy: userId,
  });
  upload.currentVersion = next;
  upload.fileName = body.fileName ?? upload.fileName;
  upload.fileUrl = body.fileUrl ?? upload.fileUrl;
  upload.mimeType = body.mimeType ?? upload.mimeType;
  if (body.status) upload.status = body.status;
  await upload.save();

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId: upload.projectId,
    taskId: upload.taskId,
    type: "asset_version_added",
    title: `Upload version added: ${upload.title}`,
    body: "",
    metadata: { uploadId: String(upload._id), version: upload.currentVersion },
  });

  return upload.toJSON();
}

export async function addFeedbackComment(tenantId, workspaceId, userId, body) {
  const comment = await DesignFeedbackComment.create({
    tenantId,
    workspaceId,
    revisionId: body.revisionId,
    taskId: body.taskId,
    uploadId: body.uploadId,
    authorId: userId,
    body: body.body,
    highlightNote: body.highlightNote ?? "",
    changeRequest: body.changeRequest ?? "",
    approvalStatus: body.approvalStatus ?? "comment",
  });
  if (body.revisionId && body.approvalStatus === "needs_revision") {
    await DesignRevision.updateOne({ _id: body.revisionId }, { $set: { status: "needs_revision" } });
  }
  return comment.toJSON();
}

export async function submitDesignerApproval(tenantId, workspaceId, userId, body) {
  const approval = await DesignDesignerApproval.create({
    tenantId,
    workspaceId,
    projectId: body.projectId,
    taskId: body.taskId,
    uploadId: body.uploadId,
    revisionId: body.revisionId,
    title: body.title,
    submittedBy: userId,
    reviewerRole: body.reviewerRole ?? "project_manager",
    status: "pending",
    notes: body.notes ?? "",
  });
  if (body.uploadId) {
    await DesignCreativeUpload.updateOne({ _id: body.uploadId }, { $set: { status: "submitted" } });
  }
  if (body.taskId) {
    await DesignTask.updateOne(
      { _id: body.taskId },
      { $set: { workflowStatus: "waiting_feedback", status: "review" } }
    );
  }
  const json = approval.toJSON();
  try {
    const { createApprovalFromDesignerSubmit } = await import("./designApprovalService.js");
    await createApprovalFromDesignerSubmit(tenantId, workspaceId, userId, json);
  } catch {
    /* unified approval is best-effort if service unavailable */
  }

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId: body.projectId,
    taskId: body.taskId,
    type: "approval_requested",
    title: `Approval requested: ${approval.title}`,
    body: approval.notes ?? "",
    metadata: { designerApprovalId: String(approval._id), uploadId: body.uploadId },
  });

  await notifyWorkspaceRoles(
    {
      tenantId,
      workspaceId,
      type: "approval_requested",
      title: "Approval requested",
      body: approval.title,
      linkKind: "approval",
      linkId: String(approval._id),
    },
    ["owner", "admin", "manager"]
  );

  return json;
}

export async function markDesignerNotificationsRead(tenantId, workspaceId, userId, ids) {
  const filter = { ...scope(tenantId, workspaceId), userId, readAt: null };
  if (ids?.length) filter._id = { $in: ids };
  await DesignNotification.updateMany(filter, { $set: { readAt: new Date() } });
}
