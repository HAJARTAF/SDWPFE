import { ApiError } from "../utils/ApiError.js";
import { EducationRequest } from "../models/EducationRequest.js";
import { formatRequest } from "../services/educationRequestService.js";
import { notifyDeptHeadsInTree } from "../services/educationSyncService.js";

const REQUESTER_ROLES = new Set(["student", "teacher", "member", "viewer"]);

function assertCanSubmitRequest(req) {
  if (req.isWorkspaceImplicit) return;
  const role = req.workspaceAccess?.workspaceRole;
  if (REQUESTER_ROLES.has(role) || role === "manager") return;
  throw ApiError.forbidden("Cannot submit requests in this role");
}

/** GET /requests — caller's requests in workspace */
export async function listMyRequests(req, res) {
  assertCanSubmitRequest(req);
  const rows = await EducationRequest.find({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    requesterUserId: req.user._id,
  })
    .sort({ createdAt: -1 })
    .lean();

  return res.json({
    requests: rows.map((r) => formatRequest(r, { [String(req.user._id)]: req.user })),
  });
}

/** POST /requests */
export async function createMyRequest(req, res) {
  assertCanSubmitRequest(req);
  const { title, description, requestType, dateFrom, dateTo, course } = req.body;
  if (!title?.trim()) throw ApiError.badRequest("title is required");

  const doc = await EducationRequest.create({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    requesterUserId: req.user._id,
    requesterRole: req.workspaceAccess?.workspaceRole ?? "member",
    title: title.trim(),
    description: description ?? "",
    requestType: requestType ?? "absence",
    dateFrom: dateFrom ? new Date(dateFrom) : null,
    dateTo: dateTo ? new Date(dateTo) : null,
    course,
    status: "pending",
  });

  await notifyDeptHeadsInTree({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    type: "request",
    title: `New request: ${doc.title}`,
    body: doc.description?.slice(0, 200) ?? "",
    linkView: "requests",
  });

  return res.status(201).json({ request: doc.toJSON() });
}
