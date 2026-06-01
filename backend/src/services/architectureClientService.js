import { ArchitectureProject } from "../models/ArchitectureProject.js";
import { ArchitecturePlan } from "../models/ArchitecturePlan.js";
import { ArchitectureRevision } from "../models/ArchitectureRevision.js";
import { ArchitectureSiteUpdate } from "../models/ArchitectureSiteUpdate.js";
import { ArchitectureCalendarEvent } from "../models/ArchitectureCalendarEvent.js";
import { ArchitectureNotification } from "../models/ArchitectureNotification.js";
import {
  ProjectClientRelation,
  CLIENT_RELATION_STATUS,
  CLIENT_PERMISSIONS,
} from "../models/ProjectClientRelation.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";

const PLAN_TYPE_LABELS = {
  floor_plan: "Floor plan",
  facade: "Facade",
  section: "Section",
  render: "3D Render",
  technical: "Technical sheet",
  bim_export: "BIM export",
  other: "Document",
};

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export async function getClientProjectIds(tenantId, workspaceId, clientId) {
  const rows = await ProjectClientRelation.find({
    ...scope(tenantId, workspaceId),
    clientId,
    status: CLIENT_RELATION_STATUS.ACTIVE,
  }).lean();
  return rows.map((r) => String(r.projectId));
}

export async function assertClientProjectAccess(tenantId, workspaceId, clientId, projectId) {
  const rel = await ProjectClientRelation.findOne({
    ...scope(tenantId, workspaceId),
    projectId,
    clientId,
    status: CLIENT_RELATION_STATUS.ACTIVE,
  });
  if (!rel) throw ApiError.forbidden("You are not linked to this project");
  return rel;
}

export async function linkClientToProject({
  tenantId,
  workspaceId,
  projectId,
  clientId,
  invitedBy,
  permissions = ["view", "comment", "approve"],
  status = CLIENT_RELATION_STATUS.ACTIVE,
}) {
  const rel = await ProjectClientRelation.findOneAndUpdate(
    { projectId, clientId },
    {
      $set: {
        tenantId,
        workspaceId,
        projectId,
        clientId,
        permissions,
        status,
        invitedBy,
        linkedAt: new Date(),
      },
    },
    { upsert: true, new: true }
  );

  await ArchitectureProject.updateOne(
    { _id: projectId },
    { $addToSet: { clientUserIds: clientId } }
  );

  await ArchitectureNotification.create({
    tenantId,
    workspaceId,
    userId: clientId,
    type: "project_invitation",
    title: "Project access granted",
    body: "Your client portal is now active for this project.",
    linkKind: "project",
    linkId: String(projectId),
  });

  return rel.toJSON();
}

/** Migrate legacy clientUserIds → ProjectClientRelation */
export async function syncLegacyClientRelations(tenantId, workspaceId) {
  const projects = await ArchitectureProject.find({ ...scope(tenantId, workspaceId), archived: false }).lean();
  for (const p of projects) {
    for (const clientId of p.clientUserIds ?? []) {
      const exists = await ProjectClientRelation.countDocuments({ projectId: p._id, clientId });
      if (exists) continue;
      await linkClientToProject({
        tenantId,
        workspaceId,
        projectId: p._id,
        clientId,
        invitedBy: p.createdBy,
        status: CLIENT_RELATION_STATUS.ACTIVE,
      });
    }
  }
}

export async function getClientHub(tenantId, workspaceId, clientId) {
  await syncLegacyClientRelations(tenantId, workspaceId);

  const relations = await ProjectClientRelation.find({
    ...scope(tenantId, workspaceId),
    clientId,
  }).lean();

  const activeIds = relations
    .filter((r) => r.status === CLIENT_RELATION_STATUS.ACTIVE)
    .map((r) => String(r.projectId));
  const pendingCount = relations.filter((r) => r.status === CLIENT_RELATION_STATUS.PENDING).length;

  const projectFilter =
    activeIds.length > 0
      ? { ...scope(tenantId, workspaceId), archived: false, _id: { $in: activeIds } }
      : { ...scope(tenantId, workspaceId), archived: false, _id: { $in: [] } };

  const now = new Date();
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 120);

  const [projects, plans, revisions, siteUpdates, events, notifications] = await Promise.all([
    ArchitectureProject.find(projectFilter).sort({ updatedAt: -1 }).lean(),
    ArchitecturePlan.find(
      activeIds.length ? { ...scope(tenantId, workspaceId), projectId: { $in: activeIds } } : { _id: null }
    )
      .sort({ updatedAt: -1 })
      .lean(),
    ArchitectureRevision.find(
      activeIds.length ? { ...scope(tenantId, workspaceId), projectId: { $in: activeIds } } : { _id: null }
    )
      .sort({ updatedAt: -1 })
      .lean(),
    ArchitectureSiteUpdate.find(
      activeIds.length ? { ...scope(tenantId, workspaceId), projectId: { $in: activeIds } } : { _id: null }
    )
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
    ArchitectureCalendarEvent.find({
      ...(activeIds.length
        ? { ...scope(tenantId, workspaceId), projectId: { $in: activeIds } }
        : { _id: null }),
      startAt: { $lte: horizon },
      audience: { $in: ["all", "client"] },
    })
      .sort({ startAt: 1 })
      .lean(),
    ArchitectureNotification.find({ ...scope(tenantId, workspaceId), userId: clientId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);

  const relByProject = Object.fromEntries(relations.map((r) => [String(r.projectId), r]));
  const canDownload = (pid) => relByProject[pid]?.permissions?.includes("download") ?? false;
  const canApprove = (pid) => relByProject[pid]?.permissions?.includes("approve") ?? false;

  const pendingValidations = revisions.filter((r) =>
    ["pending", "in_review", "needs_revision"].includes(r.status)
  );

  const nextEvent = events.find((e) => new Date(e.startAt) >= now);

  return {
    role: "client",
    stakeholderType: "external",
    capabilities: {
      canViewPlans: true,
      canDownloadPlans: activeIds.some((id) => canDownload(id)),
      canComment: true,
      canApproveMilestones: activeIds.some((id) => canApprove(id)),
      canEditFiles: false,
      canUploadPlans: false,
      canManageProjects: false,
      canCreateProjects: false,
      canViewInternalTasks: false,
      canViewTeamData: false,
    },
    meta: {
      dataSource: "mongodb",
      linkedProjectCount: activeIds.length,
      pendingInvitationCount: pendingCount,
      emptyReason:
        activeIds.length === 0
          ? pendingCount > 0
            ? "pending_invitation"
            : "not_linked"
          : null,
    },
    relations: relations.map((r) => ({
      ...r,
      id: String(r._id),
      projectId: String(r.projectId),
    })),
    stats: {
      linkedProjects: projects.length,
      pendingApprovals: pendingValidations.length,
      newDocuments: plans.filter((p) => {
        const age = Date.now() - new Date(p.updatedAt).getTime();
        return age < 7 * 86400000;
      }).length,
      unreadNotifications: notifications.filter((n) => !n.readAt).length,
      siteUpdates: siteUpdates.length,
    },
    widgets: {
      projects: projects.map((p) => ({
        ...p,
        id: String(p._id),
        permissions: relByProject[String(p._id)]?.permissions ?? [],
        relationStatus: relByProject[String(p._id)]?.status,
      })),
      timeline: siteUpdates.slice(0, 12).map((u) => ({
        ...u,
        id: String(u._id),
        kind: u.updateType,
      })),
      nextMilestone: nextEvent
        ? { ...nextEvent, id: String(nextEvent._id) }
        : projects[0]?.deadline
          ? {
              id: "deadline",
              title: "Project deadline",
              startAt: projects[0].deadline,
              eventType: "deadline",
            }
          : null,
      pendingValidations: pendingValidations.slice(0, 8).map((r) => ({
        ...r,
        id: String(r._id),
      })),
    },
    projects: projects.map((p) => ({
      ...p,
      id: String(p._id),
      permissions: relByProject[String(p._id)]?.permissions ?? [],
      planCount: plans.filter((pl) => String(pl.projectId) === String(p._id)).length,
    })),
    plans: plans.map((p) => ({
      ...p,
      id: String(p._id),
      planTypeLabel: PLAN_TYPE_LABELS[p.planType] ?? p.planType,
      canDownload: canDownload(String(p.projectId)),
    })),
    revisions: revisions.map((r) => ({
      ...r,
      id: String(r._id),
      canApprove: canApprove(String(r.projectId)),
    })),
    siteUpdates: siteUpdates.map((u) => ({ ...u, id: String(u._id) })),
    events: events.map((e) => ({ ...e, id: String(e._id) })),
    notifications: notifications.map((n) => ({ ...n, id: String(n._id) })),
    planTypeLabels: PLAN_TYPE_LABELS,
  };
}

export async function clientPatchRevision(tenantId, workspaceId, clientId, revisionId, body) {
  const rev = await ArchitectureRevision.findOne({ ...scope(tenantId, workspaceId), _id: revisionId });
  if (!rev) throw ApiError.notFound("Review item not found");

  const rel = await assertClientProjectAccess(tenantId, workspaceId, clientId, rev.projectId);
  if (!rel.permissions.includes("approve") && !rel.permissions.includes("comment")) {
    throw ApiError.forbidden("You do not have permission to review this deliverable");
  }

  if (body.status) {
    const allowed = ["approved", "rejected", "needs_revision", "minor_changes"];
    if (!allowed.includes(body.status)) {
      throw ApiError.badRequest("Invalid status for client review");
    }
    if (!rel.permissions.includes("approve") && ["approved", "rejected"].includes(body.status)) {
      throw ApiError.forbidden("Approve permission required");
    }
    rev.status = body.status;
  }
  if (body.feedback !== undefined) rev.feedback = body.feedback;
  if (body.annotationNotes !== undefined) rev.annotationNotes = body.annotationNotes;
  await rev.save();

  const project = await ArchitectureProject.findById(rev.projectId);
  if (project?.createdBy) {
    await ArchitectureNotification.create({
      tenantId,
      workspaceId,
      userId: project.createdBy,
      type: "client_review",
      title: "Client review submitted",
      body: `${rev.title}: ${rev.status}`,
      linkKind: "revision",
      linkId: String(rev._id),
    });
  }

  return rev.toJSON();
}

export async function clientRequestAccess(tenantId, workspaceId, clientId, body) {
  const message = body?.message?.trim() || "Client requested project access";
  const admins = await User.find({ tenantId, role: { $in: ["Admin", "SuperAdmin"] } })
    .select("_id")
    .lean();

  const noteRows = admins.length
    ? admins
    : [{ _id: (await ArchitectureProject.findOne({ ...scope(tenantId, workspaceId) }))?.createdBy }].filter(
        (x) => x._id
      );

  for (const u of noteRows) {
    await ArchitectureNotification.create({
      tenantId,
      workspaceId,
      userId: u._id,
      type: "access_request",
      title: "Client access request",
      body: message,
      linkKind: "client_request",
      linkId: String(clientId),
    });
  }

  return { ok: true, message: "Request sent to the project team" };
}

export async function markClientNotificationsRead(tenantId, workspaceId, clientId, ids) {
  const filter = { ...scope(tenantId, workspaceId), userId: clientId, readAt: null };
  if (ids?.length) filter._id = { $in: ids };
  await ArchitectureNotification.updateMany(filter, { $set: { readAt: new Date() } });
}
