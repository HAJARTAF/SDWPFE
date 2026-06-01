import { DesignApproval } from "../../models/DesignApproval.js";
import { DesignTask } from "../../models/DesignTask.js";
import { DesignFile } from "../../models/DesignFile.js";
import { DesignProject } from "../../models/DesignProject.js";
import { scope, mapId, asObjectId } from "./utils.js";
import { logDesignActivity, notifyDesignUsers } from "./sync.js";

const PENDING = ["submitted", "under_review", "revised", "client_review", "changes_requested"];

async function loadApproval(tenantId, workspaceId, approvalId) {
  const doc = await DesignApproval.findOne({
    _id: asObjectId(approvalId),
    ...scope(tenantId, workspaceId),
  });
  if (!doc) throw Object.assign(new Error("Approval not found"), { status: 404 });
  return doc;
}

async function syncEntityApprovalStatus(approval, status) {
  if (approval.taskId) {
    const taskStatus =
      status === "approved"
        ? "approved"
        : status === "rejected"
          ? "rejected"
          : status === "changes_requested"
            ? "revision_requested"
            : "pending";
    await DesignTask.updateOne({ _id: approval.taskId }, { $set: { approvalStatus: taskStatus } });
  }
  if (approval.entityType === "file" && approval.entityId) {
    const fileStatus =
      status === "approved"
        ? "approved"
        : status === "rejected"
          ? "rejected"
          : status === "changes_requested"
            ? "revision_requested"
            : "pending";
    await DesignFile.updateOne({ _id: approval.entityId }, { $set: { approvalStatus: fileStatus } });
  }
}

export async function fetchPendingApprovals(tenantId, workspaceId, { reviewerId } = {}) {
  const q = { ...scope(tenantId, workspaceId), status: { $in: PENDING } };
  if (reviewerId) q.reviewerId = asObjectId(reviewerId);
  const rows = await DesignApproval.find(q).sort({ updatedAt: -1 }).lean();
  return rows.map((r) => mapId({ ...r, _id: r._id }));
}

export async function approve(tenantId, workspaceId, userId, approvalId, { reviewComment } = {}) {
  const approval = await loadApproval(tenantId, workspaceId, approvalId);
  const prev = mapId(approval);

  approval.status = "approved";
  approval.reviewedAt = new Date();
  approval.reviewComment = reviewComment ?? "";
  approval.revisionRequested = false;
  approval.reviewerId = approval.reviewerId ?? userId;
  approval.approvalHistory.push({
    action: "approved",
    by: userId,
    note: reviewComment ?? "",
    fromStatus: prev.status,
    toStatus: "approved",
  });
  await approval.save();

  await syncEntityApprovalStatus(approval, "approved");

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "approval_approved",
    entityType: "approval",
    entityId: approval._id,
    projectId: approval.projectId,
    previousData: prev,
    newData: mapId(approval),
  });

  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: [String(approval.createdBy), String(approval.requestedBy ?? approval.createdBy)],
    type: "approval",
    title: "Approved",
    message: approval.title,
    entityType: "approval",
    entityId: approval._id,
    projectId: approval.projectId,
  });

  return mapId(approval);
}

export async function reject(tenantId, workspaceId, userId, approvalId, { reviewComment } = {}) {
  const approval = await loadApproval(tenantId, workspaceId, approvalId);
  const prev = mapId(approval);

  approval.status = "rejected";
  approval.reviewedAt = new Date();
  approval.reviewComment = reviewComment ?? "";
  approval.reviewerId = approval.reviewerId ?? userId;
  approval.approvalHistory.push({
    action: "rejected",
    by: userId,
    note: reviewComment ?? "",
    fromStatus: prev.status,
    toStatus: "rejected",
  });
  await approval.save();

  await syncEntityApprovalStatus(approval, "rejected");

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "approval_rejected",
    entityType: "approval",
    entityId: approval._id,
    projectId: approval.projectId,
    previousData: prev,
    newData: mapId(approval),
  });

  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: [String(approval.createdBy)],
    type: "approval",
    title: "Rejected",
    message: reviewComment ?? approval.title,
    entityType: "approval",
    entityId: approval._id,
    projectId: approval.projectId,
  });

  return mapId(approval);
}

export async function requestChanges(tenantId, workspaceId, userId, approvalId, { reviewComment } = {}) {
  const approval = await loadApproval(tenantId, workspaceId, approvalId);
  const prev = mapId(approval);

  approval.status = "changes_requested";
  approval.revisionRequested = true;
  approval.revisionInstructions = reviewComment ?? "";
  approval.reviewComment = reviewComment ?? "";
  approval.reviewedAt = new Date();
  approval.reviewerId = approval.reviewerId ?? userId;
  approval.approvalHistory.push({
    action: "changes_requested",
    by: userId,
    note: reviewComment ?? "",
    fromStatus: prev.status,
    toStatus: "changes_requested",
  });
  await approval.save();

  await syncEntityApprovalStatus(approval, "changes_requested");

  if (approval.taskId) {
    await DesignTask.updateOne({ _id: approval.taskId }, { $inc: { revisionCount: 1 } });
  }

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "approval_changes_requested",
    entityType: "approval",
    entityId: approval._id,
    projectId: approval.projectId,
    previousData: prev,
    newData: mapId(approval),
  });

  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: [String(approval.createdBy)],
    type: "revision_request",
    title: "Changes requested",
    message: reviewComment ?? approval.title,
    entityType: "approval",
    entityId: approval._id,
    projectId: approval.projectId,
  });

  return mapId(approval);
}
