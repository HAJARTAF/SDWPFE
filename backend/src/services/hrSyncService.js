import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { HrNotification } from "../models/HrNotification.js";

export function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export function getHrPersona(workspaceRole) {
  switch (workspaceRole) {
    case "owner":
    case "admin":
    case "manager":
      return "hr_manager";
    case "member":
    case "viewer":
    default:
      return "employee";
  }
}

export function isHrManagerRole(workspaceRole) {
  return getHrPersona(workspaceRole) === "hr_manager";
}

export async function createHrNotification({
  tenantId,
  workspaceId,
  userId,
  type,
  title,
  body,
  linkKind,
  linkId,
}) {
  if (!userId) return null;
  return HrNotification.create({
    tenantId,
    workspaceId,
    userId,
    type,
    title,
    body: body ?? "",
    linkKind: linkKind ?? "",
    linkId: linkId ? String(linkId) : "",
  });
}

export async function notifyUsers(payload, userIds) {
  const ids = [...new Set((userIds ?? []).filter(Boolean).map(String))];
  if (!ids.length) return 0;
  await Promise.all(ids.map((uid) => createHrNotification({ ...payload, userId: uid })));
  return ids.length;
}

export async function notifyWorkspaceRoles(
  { tenantId, workspaceId, type, title, body, linkKind, linkId },
  roles,
) {
  const roleList = [...new Set((roles ?? []).filter(Boolean))];
  if (!roleList.length) return 0;
  const accesses = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    workspaceRole: { $in: roleList },
  })
    .select("userId")
    .lean();
  const userIds = accesses.map((a) => String(a.userId));
  return notifyUsers({ tenantId, workspaceId, type, title, body, linkKind, linkId }, userIds);
}
