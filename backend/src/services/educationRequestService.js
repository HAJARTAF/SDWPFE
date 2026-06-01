import { EducationRequest } from "../models/EducationRequest.js";
import { StudentNotification } from "../models/StudentNotification.js";
import { TeacherNotification } from "../models/TeacherNotification.js";

export async function notifyRequestOutcome({ tenantId, workspaceId, userId, request, status, reviewerNote }) {
  const labels = {
    approved: "Approved",
    declined: "Declined",
    under_review: "Under review",
  };
  const title = `Request ${labels[status] ?? status}: ${request.title}`;
  const body =
    reviewerNote?.trim() ||
    (status === "approved"
      ? "Your request was approved by the department."
      : status === "declined"
        ? "Your request was declined. Contact the office for details."
        : "Your request is being reviewed.");

  const payload = {
    tenantId,
    workspaceId,
    type: "request",
    title,
    body,
    linkView: "requests",
  };

  const role = String(request.requesterRole ?? "student");
  if (role === "teacher") {
    await TeacherNotification.create({ ...payload, teacherId: userId });
    return;
  }

  await StudentNotification.create({ ...payload, studentId: userId });
}

export function formatRequest(row, usersById = {}) {
  const req = row.toJSON ? row.toJSON() : row;
  const rid = String(req.requesterUserId);
  const reviewer = req.reviewerUserId ? usersById[String(req.reviewerUserId)] : null;
  return {
    ...req,
    id: req.id ?? String(req._id),
    requesterName: usersById[rid]?.name ?? "User",
    requesterEmail: usersById[rid]?.email ?? "",
    reviewerName: reviewer?.name ?? null,
  };
}
