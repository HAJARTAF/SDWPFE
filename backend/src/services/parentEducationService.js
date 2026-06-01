import { ApiError } from "../utils/ApiError.js";
import { ParentStudentRelation } from "../models/ParentStudentRelation.js";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";

export async function getLinkedChildren({ tenantId, workspaceId, parentUserId }) {
  const relations = await ParentStudentRelation.find({
    tenantId,
    workspaceId,
    parentUserId,
  }).lean();

  if (!relations.length) return [];

  const users = await User.find({
    _id: { $in: relations.map((r) => r.studentUserId) },
  })
    .select("name email")
    .lean();

  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));
  return relations.map((r) => ({
    studentId: r.studentUserId,
    id: String(r.studentUserId),
    name: byId[String(r.studentUserId)]?.name ?? "Student",
    email: byId[String(r.studentUserId)]?.email ?? "",
    relationship: r.relationship ?? "Parent",
  }));
}

export async function assertChildLinked({ tenantId, workspaceId, parentUserId, studentId }) {
  const link = await ParentStudentRelation.findOne({
    tenantId,
    workspaceId,
    parentUserId,
    studentUserId: studentId,
  });
  if (!link) throw ApiError.forbidden("You are not linked to this student in this workspace");
  return link;
}

export async function listTeachersForWorkspace({ tenantId, workspaceId }) {
  const rows = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    workspaceRole: { $in: ["teacher", "manager", "admin"] },
  }).lean();
  if (!rows.length) return [];
  const users = await User.find({ _id: { $in: rows.map((r) => r.userId) } })
    .select("name email")
    .lean();
  return users.map((u) => ({
    id: String(u._id),
    name: u.name,
    email: u.email,
  }));
}

export function assertParent(req) {
  if (req.isWorkspaceImplicit) return;
  const role = req.workspaceAccess?.workspaceRole;
  if (role === "viewer") return;
  throw ApiError.forbidden("This endpoint is for parents only");
}

export function withId(doc) {
  if (!doc) return doc;
  if (Array.isArray(doc)) return doc.map(withId);
  const id = doc._id != null ? String(doc._id) : doc.id;
  return { ...doc, id };
}
