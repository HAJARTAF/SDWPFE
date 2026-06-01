import mongoose from "mongoose";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { StudentNotification } from "../models/StudentNotification.js";
import { TeacherNotification } from "../models/TeacherNotification.js";
import { ParentNotification } from "../models/ParentNotification.js";
import { ParentStudentRelation } from "../models/ParentStudentRelation.js";
import { Workspace } from "../models/Workspace.js";
import { getDescendantWorkspaceIds } from "./educationAdminService.js";
import { collectAnnouncementRecipientIds } from "../utils/announcementAudience.js";

/**
 * In-app notifications keep student, teacher, and parent dashboards aligned
 * when department head or staff change shared education data.
 */
export async function notifyEducationUsers({
  tenantId,
  workspaceId,
  userIds,
  type,
  title,
  body = "",
  linkView,
}) {
  const ids = [...new Set(userIds.map((id) => String(id)).filter(Boolean))];
  if (!ids.length) return;

  await StudentNotification.insertMany(
    ids.map((studentId) => ({
      tenantId,
      workspaceId,
      studentId,
      type,
      title,
      body: body?.slice(0, 1000) ?? "",
      linkView: linkView?.slice(0, 60),
    }))
  );
}

export async function notifyWorkspaceRoleMembers({
  tenantId,
  workspaceId,
  roles,
  type,
  title,
  body,
  linkView,
}) {
  const accesses = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    workspaceRole: { $in: roles },
  })
    .select("userId")
    .lean();

  await notifyEducationUsers({
    tenantId,
    workspaceId,
    userIds: accesses.map((a) => a.userId),
    type,
    title,
    body,
    linkView,
  });
}

export async function notifyUserInWorkspace({
  tenantId,
  workspaceId,
  userId,
  type,
  title,
  body,
  linkView,
}) {
  await notifyEducationUsers({
    tenantId,
    workspaceId,
    userIds: [userId],
    type,
    title,
    body,
    linkView,
  });
}

export async function resolveEducationRootWorkspaceId(tenantId, workspaceId) {
  let cur = await Workspace.findOne({ _id: workspaceId, tenantId }).lean();
  if (!cur) return workspaceId;
  while (cur.parentWorkspaceId) {
    cur = await Workspace.findOne({ _id: cur.parentWorkspaceId, tenantId }).lean();
    if (!cur) break;
  }
  return cur?._id ?? workspaceId;
}

/** Workspace IDs used when loading hub data (department root + current class context). */
export async function resolveEducationHubWorkspaceIds(tenantId, workspaceId) {
  const { resolveStudentClassWorkspace } = await import("./studentEducationService.js");
  const rootId = await resolveEducationRootWorkspaceId(tenantId, workspaceId);
  const classCtx = await resolveStudentClassWorkspace(tenantId, workspaceId);
  const ids = new Set([String(rootId), String(workspaceId)]);
  if (classCtx?.classWorkspaceId) ids.add(String(classCtx.classWorkspaceId));
  return [...ids].map((id) => new mongoose.Types.ObjectId(id));
}

/** Notify department heads / admins in the school workspace tree */
export async function notifyDeptHeadsInTree({
  tenantId,
  workspaceId,
  type,
  title,
  body,
  linkView,
}) {
  const rootId = await resolveEducationRootWorkspaceId(tenantId, workspaceId);
  const scopeIds = await getDescendantWorkspaceIds(rootId, tenantId);
  const accesses = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId: { $in: scopeIds.map((id) => new mongoose.Types.ObjectId(id)) },
    workspaceRole: { $in: ["manager", "admin", "owner"] },
  })
    .select("userId workspaceId")
    .lean();

  const byUser = new Map();
  for (const a of accesses) {
    byUser.set(String(a.userId), a.workspaceId);
  }

  await Promise.all(
    [...byUser.entries()].map(([userId, wsId]) =>
      notifyEducationUsers({
        tenantId,
        workspaceId: wsId,
        userIds: [userId],
        type,
        title,
        body,
        linkView,
      })
    )
  );
}

export async function notifyTeachersInWorkspace({
  tenantId,
  workspaceId,
  teacherIds,
  type,
  title,
  body,
  linkView,
}) {
  const ids = [...new Set(teacherIds.map((id) => String(id)).filter(Boolean))];
  if (!ids.length) return;

  await TeacherNotification.insertMany(
    ids.map((teacherId) => ({
      tenantId,
      workspaceId,
      teacherId,
      type,
      title,
      body: body?.slice(0, 1000) ?? "",
      linkView: linkView?.slice(0, 60),
    }))
  );
}

/**
 * Push announcement alerts to student, teacher, and parent notification feeds.
 */
export async function notifyAnnouncementAudience({
  tenantId,
  schoolRootWorkspaceId,
  targets,
  title,
  body = "",
  linkView = "announcements",
}) {
  const recipientIds = await collectAnnouncementRecipientIds(
    String(tenantId),
    String(schoolRootWorkspaceId),
    targets
  );
  if (!recipientIds.length) return;

  const accesses = await UserWorkspaceAccess.find({
    tenantId,
    userId: { $in: recipientIds },
  })
    .select("userId workspaceId workspaceRole")
    .lean();

  const rootId = String(schoolRootWorkspaceId);
  const rootOid = new mongoose.Types.ObjectId(rootId);
  const byUser = new Map();

  for (const a of accesses) {
    const uid = String(a.userId);
    if (!byUser.has(uid)) {
      byUser.set(uid, { roles: new Set(), workspaceIds: new Set() });
    }
    const entry = byUser.get(uid);
    entry.roles.add(a.workspaceRole);
    entry.workspaceIds.add(String(a.workspaceId));
  }

  const viewerIds = [...byUser.entries()]
    .filter(([, e]) => e.roles.has("viewer"))
    .map(([uid]) => uid);
  const parentRels =
    viewerIds.length > 0
      ? await ParentStudentRelation.find({
          tenantId,
          parentUserId: { $in: viewerIds },
        }).lean()
      : [];

  const parentCtx = new Map();
  for (const rel of parentRels) {
    parentCtx.set(String(rel.parentUserId), {
      studentId: rel.studentUserId,
      workspaceId: rel.workspaceId,
    });
  }

  const trimmedBody = body?.slice(0, 1000) ?? "";
  const trimmedLink = linkView?.slice(0, 60) ?? "announcements";
  const studentRows = [];
  const teacherRows = [];
  const parentRows = [];

  for (const [userId, { roles, workspaceIds }] of byUser) {
    const notifyWs = workspaceIds.has(rootId)
      ? rootOid
      : new mongoose.Types.ObjectId([...workspaceIds][0]);

    if (roles.has("student")) {
      studentRows.push({
        tenantId,
        workspaceId: notifyWs,
        studentId: userId,
        type: "announcement",
        title,
        body: trimmedBody,
        linkView: trimmedLink,
      });
    }
    if (roles.has("teacher")) {
      teacherRows.push({
        tenantId,
        workspaceId: notifyWs,
        teacherId: userId,
        type: "announcement",
        title,
        body: trimmedBody,
        linkView: trimmedLink,
      });
    }
    if (roles.has("viewer")) {
      const rel = parentCtx.get(userId);
      if (rel) {
        parentRows.push({
          tenantId,
          workspaceId: rel.workspaceId,
          parentUserId: userId,
          studentId: rel.studentId,
          type: "announcement",
          title,
          body: trimmedBody,
          linkView: trimmedLink,
        });
      }
    }
  }

  await Promise.all([
    studentRows.length ? StudentNotification.insertMany(studentRows) : null,
    teacherRows.length ? TeacherNotification.insertMany(teacherRows) : null,
    parentRows.length ? ParentNotification.insertMany(parentRows) : null,
  ]);
}

export async function notifyWorkspaceTeachers({
  tenantId,
  workspaceId,
  type,
  title,
  body,
  linkView,
}) {
  const accesses = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    workspaceRole: { $in: ["teacher", "manager", "admin", "owner"] },
  })
    .select("userId")
    .lean();

  await notifyTeachersInWorkspace({
    tenantId,
    workspaceId,
    teacherIds: accesses.map((a) => a.userId),
    type,
    title,
    body,
    linkView,
  });
}
