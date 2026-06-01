import mongoose from "mongoose";
import { DesignProject } from "../models/DesignProject.js";
import { DesignTask } from "../models/DesignTask.js";
import { DesignApproval } from "../models/DesignApproval.js";
import { DesignApprovalComment } from "../models/DesignApprovalComment.js";
import { DesignCreativeUpload } from "../models/DesignCreativeUpload.js";
import { DesignDeliverable } from "../models/DesignDeliverable.js";
import { DesignCalendarEvent } from "../models/DesignCalendarEvent.js";
import { DesignProjectActivity } from "../models/DesignProjectActivity.js";
import { DesignNotification } from "../models/DesignNotification.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { createDesignNotification, notifyUsers } from "./designSyncService.js";
import { applyApprovalAction } from "./designApprovalService.js";

const CLIENT_SAFE_ACTIVITY_TYPES = new Set([
  "project_created",
  "project_updated",
  "task_completed",
  "approval_requested",
  "approval_approved",
  "approval_rejected",
  "approval_revision",
  "deliverable_added",
  "calendar_event_created",
  "approval_reviewed",
]);

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

function mapId(doc) {
  if (!doc) return null;
  const raw = doc.toJSON ? doc.toJSON() : doc;
  const id = raw.id ?? raw._id;
  return { ...raw, id: id != null ? String(id) : undefined };
}

function sanitizeProject(p) {
  const {
    budget,
    estimatedBudget,
    approvedBudget,
    revenue,
    internalNotes,
    memberIds,
    graphicDesignerIds,
    copywriterIds,
    editorIds,
    marketingManagerId,
    socialMediaManagerId,
    projectManagerId,
    ...rest
  } = p;
  return {
    ...mapId(rest),
    milestones: (rest.milestones ?? []).map((m) => ({
      title: m.title,
      dueDate: m.dueDate,
      completed: Boolean(m.completed),
      order: m.order ?? 0,
    })),
  };
}

/** Projects the client user may access in this workspace. */
export async function getClientProjectIds(tenantId, workspaceId, userId) {
  const uid = String(userId);
  const projects = await DesignProject.find({
    ...scope(tenantId, workspaceId),
    archived: false,
    clientVisibility: { $ne: false },
    $or: [{ clientUserIds: userId }, { clientUserIds: new mongoose.Types.ObjectId(uid) }],
  })
    .select("_id")
    .lean();
  return projects.map((p) => String(p._id));
}

export async function assertClientProjectAccess(tenantId, workspaceId, userId, projectId) {
  const ids = await getClientProjectIds(tenantId, workspaceId, userId);
  if (!ids.includes(String(projectId))) {
    throw ApiError.forbidden("You do not have access to this project");
  }
}

export async function grantClientProjectAccess({
  tenantId,
  workspaceId,
  projectId,
  clientUserIds,
  invitedBy,
}) {
  const project = await DesignProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
    archived: false,
  });
  if (!project) return null;

  const toAdd = (clientUserIds ?? [])
    .map((id) => {
      try {
        return new mongoose.Types.ObjectId(id);
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  if (!toAdd.length) return mapId(project);

  const existing = new Set((project.clientUserIds ?? []).map(String));
  for (const id of toAdd) {
    if (!existing.has(String(id))) {
      project.clientUserIds.push(id);
      existing.add(String(id));
    }
  }
  await project.save();

  const notifyIds = toAdd.map(String).filter((id) => String(invitedBy) !== id);
  if (notifyIds.length) {
    await notifyUsers(
      {
        tenantId,
        workspaceId,
        type: "approval",
        title: "Project portal access",
        body: `You can now follow "${project.name}" in the client portal.`,
        linkKind: "project",
        linkId: String(project._id),
      },
      notifyIds
    );
  }

  return mapId(project);
}

export async function getClientHub(tenantId, workspaceId, userId) {
  const projectIds = await getClientProjectIds(tenantId, workspaceId, userId);
  const s = scope(tenantId, workspaceId);
  const now = new Date();
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 120);

  const projectFilter =
    projectIds.length > 0
      ? { ...s, archived: false, _id: { $in: projectIds } }
      : { ...s, archived: false, _id: { $in: [] } };

  const [
    projects,
    approvals,
    uploads,
    deliverables,
    events,
    activities,
    notifications,
    tasks,
    pmAccess,
  ] = await Promise.all([
    DesignProject.find(projectFilter).sort({ updatedAt: -1 }).lean(),
    projectIds.length
      ? DesignApproval.find({
          ...s,
          projectId: { $in: projectIds },
          clientVisible: true,
          status: {
            $in: ["client_review", "approved", "published", "changes_requested", "revised"],
          },
        })
          .sort({ updatedAt: -1 })
          .limit(100)
          .lean()
      : [],
    projectIds.length
      ? DesignCreativeUpload.find({
          ...s,
          projectId: { $in: projectIds },
          status: { $in: ["approved", "submitted", "in_review"] },
        })
          .sort({ updatedAt: -1 })
          .limit(80)
          .lean()
      : [],
    projectIds.length
      ? DesignDeliverable.find({
          ...s,
          projectId: { $in: projectIds },
          approvalStatus: { $in: ["approved"] },
        })
          .sort({ updatedAt: -1 })
          .limit(50)
          .lean()
      : [],
    projectIds.length
      ? DesignCalendarEvent.find({
          ...s,
          startAt: { $gte: now, $lte: horizon },
          $or: [
            { projectId: { $in: projectIds } },
            { audience: { $in: ["all", "client"] }, projectId: { $exists: false } },
            { audience: { $in: ["all", "client"] }, projectId: null },
          ],
        })
          .sort({ startAt: 1 })
          .lean()
      : [],
    projectIds.length
      ? DesignProjectActivity.find({
          ...s,
          projectId: { $in: projectIds },
          type: { $in: [...CLIENT_SAFE_ACTIVITY_TYPES] },
        })
          .sort({ createdAt: -1 })
          .limit(80)
          .lean()
      : [],
    DesignNotification.find({ ...s, userId }).sort({ createdAt: -1 }).limit(40).lean(),
    projectIds.length
      ? DesignTask.find({
          ...s,
          projectId: { $in: projectIds },
          status: { $in: ["review", "done"] },
        })
          .select("title status workflowStatus projectId dueDate completedAt updatedAt")
          .lean()
      : [],
    UserWorkspaceAccess.findOne({ tenantId, workspaceId, userId }).populate(
      "userId",
      "name email"
    ),
  ]);

  const pmIds = [
    ...new Set(
      projects
        .map((p) => (p.projectManagerId ? String(p.projectManagerId) : null))
        .filter(Boolean)
    ),
  ];
  const pms =
    pmIds.length > 0
      ? await User.find({ _id: { $in: pmIds } }).select("name email").lean()
      : [];
  const pmById = Object.fromEntries(pms.map((u) => [String(u._id), u]));

  const pendingReview = approvals.filter((a) => a.status === "client_review").length;
  const approvedCount = approvals.filter((a) =>
    ["approved", "published"].includes(a.status)
  ).length;

  const timeline = [
    ...activities.map((a) => ({
      id: String(a._id),
      kind: "activity",
      at: a.createdAt,
      title: a.title,
      body: a.body ?? "",
      projectId: a.projectId ? String(a.projectId) : undefined,
      type: a.type,
    })),
    ...projects.flatMap((p) =>
      (p.milestones ?? []).map((m, i) => ({
        id: `ms-${p._id}-${i}`,
        kind: "milestone",
        at: m.dueDate ?? p.updatedAt,
        title: m.title,
        body: m.completed ? "Completed" : "Upcoming milestone",
        projectId: String(p._id),
        type: "milestone",
        completed: Boolean(m.completed),
      }))
    ),
    ...tasks
      .filter((t) => t.status === "done")
      .map((t) => ({
        id: `task-${t._id}`,
        kind: "task",
        at: t.completedAt ?? t.updatedAt,
        title: t.title,
        body: "Deliverable completed",
        projectId: String(t.projectId),
        type: "task_completed",
      })),
    ...approvals
      .filter((a) => ["approved", "published"].includes(a.status))
      .map((a) => ({
        id: `ap-${a._id}`,
        kind: "validation",
        at: a.reviewedAt ?? a.updatedAt,
        title: a.title,
        body: "Approved",
        projectId: a.projectId ? String(a.projectId) : undefined,
        type: "validation",
      })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));

  const calendarItems = [
    ...events.map((e) => ({
      id: String(e._id),
      title: e.title,
      startAt: e.startAt,
      endAt: e.endAt,
      projectId: e.projectId ? String(e.projectId) : undefined,
      kind: e.type ?? "event",
    })),
    ...projects
      .filter((p) => p.dueDate)
      .map((p) => ({
        id: `deadline-${p._id}`,
        title: `${p.name} — deadline`,
        startAt: p.dueDate,
        endAt: p.dueDate,
        projectId: String(p._id),
        kind: "deadline",
      })),
  ].sort((a, b) => new Date(a.startAt) - new Date(b.startAt));

  const downloads = [
    ...uploads
      .filter((u) => u.status === "approved" && u.fileUrl)
      .map((u) => ({
        id: String(u._id),
        title: u.title,
        fileName: u.fileName,
        fileUrl: u.fileUrl,
        mimeType: u.mimeType,
        projectId: u.projectId ? String(u.projectId) : undefined,
        kind: "creative_upload",
        version: u.currentVersion,
      })),
    ...deliverables
      .filter((d) => d.fileUrl)
      .map((d) => ({
        id: String(d._id),
        title: d.title ?? "Deliverable",
        fileName: d.fileUrl.split("/").pop() ?? "",
        fileUrl: d.fileUrl,
        mimeType: d.mimeType ?? "",
        projectId: d.projectId ? String(d.projectId) : undefined,
        kind: "deliverable",
      })),
    ...projects.flatMap((p) =>
      (p.documentUrls ?? []).map((url, i) => ({
        id: `doc-${p._id}-${i}`,
        title: `Project document ${i + 1}`,
        fileName: url.split("/").pop() ?? "document",
        fileUrl: url,
        mimeType: "",
        projectId: String(p._id),
        kind: "document",
      }))
    ),
  ];

  return {
    projects: projects.map(sanitizeProject),
    stats: {
      projectCount: projects.length,
      pendingReview,
      approvedCount,
      deliverableCount: downloads.length,
      unreadNotifications: notifications.filter((n) => !n.read).length,
    },
    approvals: approvals.map(mapId),
    deliverables: uploads.map(mapId),
    downloads,
    events: events.map(mapId),
    calendarItems,
    timeline,
    notifications: notifications.map(mapId),
    projectManagers: pmIds.map((id) => ({
      userId: id,
      name: pmById[id]?.name ?? "Project Manager",
      email: pmById[id]?.email ?? "",
    })),
    workspaceRole: pmAccess?.workspaceRole ?? "viewer",
  };
}

export async function getClientProjectDetail(tenantId, workspaceId, userId, projectId) {
  await assertClientProjectAccess(tenantId, workspaceId, userId, projectId);
  const s = scope(tenantId, workspaceId);
  const project = await DesignProject.findOne({
    ...s,
    _id: projectId,
    archived: false,
  }).lean();
  if (!project) return null;

  const [tasks, approvals, uploads] = await Promise.all([
    DesignTask.find({
      ...s,
      projectId,
      status: { $in: ["review", "done", "in_progress"] },
    })
      .select("title status workflowStatus dueDate progressPercent")
      .lean(),
    DesignApproval.find({
      ...s,
      projectId,
      clientVisible: true,
    })
      .sort({ updatedAt: -1 })
      .lean(),
    DesignCreativeUpload.find({
      ...s,
      projectId,
      status: { $in: ["submitted", "in_review", "approved"] },
    })
      .sort({ updatedAt: -1 })
      .lean(),
  ]);

  return {
    project: sanitizeProject(project),
    tasks: tasks.map((t) => {
      const { internalNotes, ...rest } = t;
      return mapId(rest);
    }),
    approvals: approvals.map(mapId),
    previews: uploads.map(mapId),
  };
}

export async function clientApprovalFeedback(tenantId, workspaceId, userId, approvalId, body) {
  const approval = await DesignApproval.findOne({
    ...scope(tenantId, workspaceId),
    _id: approvalId,
    clientVisible: true,
  });
  if (!approval) throw ApiError.notFound("Approval not found");
  if (approval.projectId) {
    await assertClientProjectAccess(tenantId, workspaceId, userId, approval.projectId);
  }

  const result = await applyApprovalAction(
    tenantId,
    workspaceId,
    userId,
    approvalId,
    "client_feedback",
    body
  );

  if (approval.createdBy) {
    const notifyId = approval.createdBy;
    await createDesignNotification({
      tenantId,
      workspaceId,
      userId: notifyId,
      type: "revision_request",
      title:
        body.clientStatus === "approved"
          ? "Client approved deliverable"
          : "Client requested changes",
      body: approval.title,
      linkKind: "approval",
      linkId: String(approvalId),
    });
  }

  return result;
}

export async function clientPostApprovalComment(tenantId, workspaceId, userId, approvalId, body) {
  const approval = await DesignApproval.findOne({
    ...scope(tenantId, workspaceId),
    _id: approvalId,
    clientVisible: true,
  });
  if (!approval) throw ApiError.notFound("Approval not found");
  if (approval.projectId) {
    await assertClientProjectAccess(tenantId, workspaceId, userId, approval.projectId);
  }
  const text = body.body?.trim();
  if (!text) throw ApiError.badRequest("Comment body is required");

  const comment = await DesignApprovalComment.create({
    ...scope(tenantId, workspaceId),
    approvalId,
    authorId: userId,
    body: text,
    visibility: "client",
  });

  if (approval.createdBy) {
    await createDesignNotification({
      tenantId,
      workspaceId,
      userId: approval.createdBy,
      type: "workflow_comment",
      title: "Client comment on deliverable",
      body: text.slice(0, 120),
      linkKind: "approval",
      linkId: String(approvalId),
    });
  }

  return mapId(comment);
}

export async function markClientNotificationsRead(tenantId, workspaceId, userId, ids) {
  const filter = { ...scope(tenantId, workspaceId), userId };
  if (ids?.length) filter._id = { $in: ids };
  await DesignNotification.updateMany(filter, { $set: { read: true } });
  return { ok: true };
}

/** PM: link workspace users (typically viewers) to a project. */
export async function linkClientsToProject(tenantId, workspaceId, projectId, body, invitedBy) {
  const userIds = body.clientUserIds ?? body.userIds ?? [];
  if (!userIds.length) throw ApiError.badRequest("clientUserIds is required");

  for (const uid of userIds) {
    const access = await UserWorkspaceAccess.findOne({
      tenantId,
      workspaceId,
      userId: uid,
    }).lean();
    if (!access) {
      throw ApiError.badRequest(`User ${uid} is not a member of this workspace`);
    }
  }

  return grantClientProjectAccess({
    tenantId,
    workspaceId,
    projectId,
    clientUserIds: userIds,
    invitedBy,
  });
}
