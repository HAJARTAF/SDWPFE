import mongoose from "mongoose";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { Workspace } from "../models/Workspace.js";
import { ParentStudentRelation } from "../models/ParentStudentRelation.js";
import { EducationAnnouncement } from "../models/EducationAnnouncement.js";
import { getDescendantWorkspaceIds } from "../services/educationAdminService.js";
import { resolveStudentClassWorkspace } from "../services/studentEducationService.js";
import { ApiError } from "./ApiError.js";

async function resolveEducationRootWorkspaceId(tenantId, workspaceId) {
  let cur = await Workspace.findOne({ _id: workspaceId, tenantId }).lean();
  if (!cur) return workspaceId;
  while (cur.parentWorkspaceId) {
    cur = await Workspace.findOne({ _id: cur.parentWorkspaceId, tenantId }).lean();
    if (!cur) break;
  }
  return cur?._id ?? workspaceId;
}

const ROLE_TARGET_TYPES = new Set(["all", "students", "teachers", "parents", "managers"]);
const WORKSPACE_TARGET_TYPES = new Set(["grade", "group"]);

/** @typedef {{ type: string, workspaceId?: import('mongoose').Types.ObjectId | null }} AudienceTarget */

/**
 * Parse audience from POST body (multi-select) or legacy single `audience` field.
 * @returns {AudienceTarget[]}
 */
export function parseAudienceTargets(body) {
  if (Array.isArray(body.audienceTargets) && body.audienceTargets.length > 0) {
    const out = [];
    for (const raw of body.audienceTargets) {
      const type = String(raw?.type ?? "").trim();
      if (!type) continue;
      if (ROLE_TARGET_TYPES.has(type)) {
        out.push({ type, workspaceId: null });
        continue;
      }
      if (WORKSPACE_TARGET_TYPES.has(type) && raw.workspaceId) {
        out.push({
          type,
          workspaceId: new mongoose.Types.ObjectId(String(raw.workspaceId)),
        });
      }
    }
    const deduped = dedupeTargets(out);
    if (deduped.length) return deduped;
  }

  const audience = String(body.audience ?? "all").trim();
  if (audience === "grade" && body.targetGradeId) {
    return [{ type: "grade", workspaceId: new mongoose.Types.ObjectId(String(body.targetGradeId)) }];
  }
  if (audience === "group" && body.targetGroupId) {
    return [{ type: "group", workspaceId: new mongoose.Types.ObjectId(String(body.targetGroupId)) }];
  }
  if (ROLE_TARGET_TYPES.has(audience)) {
    return [{ type: audience, workspaceId: null }];
  }
  return [{ type: "all", workspaceId: null }];
}

function dedupeTargets(targets) {
  const seen = new Set();
  const out = [];
  for (const t of targets) {
    const key =
      t.workspaceId != null ? `${t.type}:${String(t.workspaceId)}` : t.type;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  if (out.some((t) => t.type === "all")) return [{ type: "all", workspaceId: null }];
  return out;
}

/** @param {import('../models/EducationAnnouncement.js').EducationAnnouncement | object} ann */
export function getAnnouncementTargets(ann) {
  if (Array.isArray(ann.audienceTargets) && ann.audienceTargets.length > 0) {
    return ann.audienceTargets.map((t) => ({
      type: t.type,
      workspaceId: t.workspaceId ?? null,
    }));
  }
  const audience = ann.audience ?? "all";
  if (audience === "grade" && ann.targetGradeId) {
    return [{ type: "grade", workspaceId: ann.targetGradeId }];
  }
  if (audience === "group" && ann.targetGroupId) {
    return [{ type: "group", workspaceId: ann.targetGroupId }];
  }
  if (ROLE_TARGET_TYPES.has(audience)) {
    return [{ type: audience, workspaceId: null }];
  }
  return [{ type: "all", workspaceId: null }];
}

function targetMatches(target, ctx) {
  const type = target.type;
  if (type === "all") return true;
  if (type === "students") return ctx.roles.has("student");
  if (type === "teachers") return ctx.roles.has("teacher");
  if (type === "managers") return ctx.roles.has("manager");
  if (type === "parents") {
    return ctx.roles.has("viewer") || ctx.parentChildGroupIds.length > 0;
  }
  if (type === "grade") {
    const gid = String(target.workspaceId);
    return ctx.gradeIds.has(gid) || ctx.memberWorkspaceIds.has(gid);
  }
  if (type === "group") {
    const wid = String(target.workspaceId);
    return ctx.memberWorkspaceIds.has(wid) || ctx.parentChildGroupIds.includes(wid);
  }
  return false;
}

/** @param {object} announcement @param {Awaited<ReturnType<typeof buildAnnouncementViewerContext>>} ctx */
export function announcementVisibleToViewer(announcement, ctx) {
  const targets = getAnnouncementTargets(announcement);
  return targets.some((t) => targetMatches(t, ctx));
}

/**
 * @param {{ tenantId: import('mongoose').Types.ObjectId, userId: import('mongoose').Types.ObjectId, workspaceRole?: string, studentId?: import('mongoose').Types.ObjectId }} params
 */
export async function buildAnnouncementViewerContext({
  tenantId,
  userId,
  workspaceRole,
  studentId,
}) {
  const accesses = await UserWorkspaceAccess.find({ tenantId, userId })
    .select("workspaceId workspaceRole")
    .lean();

  const memberWorkspaceIds = new Set(accesses.map((a) => String(a.workspaceId)));
  const roles = new Set(accesses.map((a) => a.workspaceRole));
  if (workspaceRole) roles.add(workspaceRole);

  const gradeIds = new Set();
  const wsIds = [...memberWorkspaceIds];
  if (wsIds.length) {
    const workspaces = await Workspace.find({
      _id: { $in: wsIds.map((id) => new mongoose.Types.ObjectId(id)) },
      tenantId,
    })
      .select("parentWorkspaceId type")
      .lean();
    for (const ws of workspaces) {
      if (ws.parentWorkspaceId) gradeIds.add(String(ws.parentWorkspaceId));
      if (ws.type === "grade") gradeIds.add(String(ws._id));
    }
  }

  let parentChildGroupIds = [];
  if (roles.has("viewer")) {
    const relQuery = { tenantId, parentUserId: userId };
    if (studentId) relQuery.studentUserId = studentId;
    const rels = await ParentStudentRelation.find(relQuery).lean();
    for (const r of rels) {
      const ctx = await resolveStudentClassWorkspace(tenantId, r.workspaceId);
      if (ctx?.classWorkspaceId) {
        parentChildGroupIds.push(String(ctx.classWorkspaceId));
      }
    }
    parentChildGroupIds = [...new Set(parentChildGroupIds)];
  }

  if (roles.has("student") && studentId) {
    for (const wsId of memberWorkspaceIds) {
      const ctx = await resolveStudentClassWorkspace(tenantId, wsId);
      if (ctx?.classWorkspaceId) memberWorkspaceIds.add(String(ctx.classWorkspaceId));
    }
  }

  return {
    roles,
    memberWorkspaceIds,
    gradeIds,
    parentChildGroupIds,
  };
}

export function filterAnnouncementsForViewer(announcements, ctx) {
  return announcements.filter((a) => announcementVisibleToViewer(a, ctx));
}

/**
 * Load school announcements visible to the current user (department head posts live on the root workspace).
 * @param {{
 *   tenantId: import('mongoose').Types.ObjectId,
 *   anchorWorkspaceId: import('mongoose').Types.ObjectId,
 *   userId: import('mongoose').Types.ObjectId,
 *   workspaceRole?: string,
 *   studentId?: import('mongoose').Types.ObjectId,
 *   limit?: number,
 * }} params
 */
export async function listAnnouncementsForViewer({
  tenantId,
  anchorWorkspaceId,
  userId,
  workspaceRole,
  studentId,
  limit = 30,
}) {
  const schoolRootId = await resolveEducationRootWorkspaceId(tenantId, anchorWorkspaceId);
  const wsIds = new Set([String(schoolRootId), String(anchorWorkspaceId)]);

  if (workspaceRole === "student" || studentId) {
    const classCtx = await resolveStudentClassWorkspace(tenantId, anchorWorkspaceId);
    if (classCtx?.classWorkspaceId) wsIds.add(String(classCtx.classWorkspaceId));
  }

  const rows = await EducationAnnouncement.find({
    tenantId,
    workspaceId: { $in: [...wsIds].map((id) => new mongoose.Types.ObjectId(id)) },
    $or: [{ status: "published" }, { status: { $exists: false } }],
  })
    .sort({ pinned: -1, createdAt: -1 })
    .limit(100)
    .lean();

  const ctx = await buildAnnouncementViewerContext({
    tenantId,
    userId,
    workspaceRole,
    studentId,
  });
  return filterAnnouncementsForViewer(rows, ctx).slice(0, limit);
}

/**
 * Validate grade/group targets belong to the school subtree.
 * @param {string} tenantId
 * @param {string} rootWorkspaceId
 * @param {AudienceTarget[]} targets
 */
export async function assertAudienceTargetsInScope(tenantId, rootWorkspaceId, targets) {
  const allowed = new Set(
    (await getDescendantWorkspaceIds(rootWorkspaceId, tenantId)).map(String)
  );
  allowed.add(String(rootWorkspaceId));

  for (const t of targets) {
    if (!WORKSPACE_TARGET_TYPES.has(t.type)) continue;
    if (!t.workspaceId || !allowed.has(String(t.workspaceId))) {
      throw ApiError.badRequest("Invalid audience target workspace");
    }
  }
}

const ROLE_TO_ACCESS = {
  students: ["student"],
  teachers: ["teacher"],
  parents: ["viewer"],
  managers: ["manager"],
};

/**
 * Collect user IDs to notify when an announcement is published.
 * @param {string} tenantId
 * @param {string} rootWorkspaceId
 * @param {AudienceTarget[]} targets
 */
export async function collectAnnouncementRecipientIds(tenantId, rootWorkspaceId, targets) {
  const descendantIds = await getDescendantWorkspaceIds(rootWorkspaceId, tenantId);
  const allWs = [
    ...new Set([String(rootWorkspaceId), ...descendantIds.map(String)]),
  ].map((id) => new mongoose.Types.ObjectId(id));

  const userIds = new Set();

  async function addMembersForWorkspaces(wsIds, roles) {
    if (!wsIds.length) return;
    const ids = await UserWorkspaceAccess.find({
      tenantId,
      workspaceId: { $in: wsIds },
      workspaceRole: { $in: roles },
    })
      .distinct("userId");
    ids.forEach((id) => userIds.add(String(id)));
  }

  for (const t of targets) {
    if (t.type === "all") {
      await addMembersForWorkspaces(allWs, [
        "student",
        "teacher",
        "viewer",
        "manager",
        "owner",
        "admin",
      ]);
      continue;
    }
    if (ROLE_TO_ACCESS[t.type]) {
      await addMembersForWorkspaces(allWs, ROLE_TO_ACCESS[t.type]);
      continue;
    }
    if (t.type === "grade" && t.workspaceId) {
      const childGroups = await Workspace.find({
        tenantId,
        parentWorkspaceId: t.workspaceId,
        archivedAt: null,
      })
        .select("_id")
        .lean();
      const wsIds = [
        t.workspaceId,
        ...childGroups.map((g) => g._id),
      ];
      await addMembersForWorkspaces(wsIds, [
        "student",
        "teacher",
        "viewer",
        "manager",
      ]);
      continue;
    }
    if (t.type === "group" && t.workspaceId) {
      await addMembersForWorkspaces([t.workspaceId], [
        "student",
        "teacher",
        "viewer",
      ]);
    }
  }

  return [...userIds].map((id) => new mongoose.Types.ObjectId(id));
}

const ROLE_LABELS = {
  all: "Entire school",
  students: "Students",
  teachers: "Teachers",
  parents: "Parents",
  managers: "Department leads",
};

/**
 * Human-readable audience summary for admin lists.
 * @param {object} ann
 * @param {{ grades?: Array<{ id: string, name: string, groups?: Array<{ id: string, name: string }> }>, unassignedGroups?: Array<{ id: string, name: string }> }} hierarchy
 */
export function formatAudienceSummary(ann, hierarchy) {
  const targets = getAnnouncementTargets(ann);
  if (targets.some((t) => t.type === "all")) return ROLE_LABELS.all;

  const wsName = new Map();
  for (const g of hierarchy?.grades ?? []) {
    wsName.set(g.id, g.name);
    for (const gr of g.groups ?? []) wsName.set(gr.id, gr.name);
  }
  for (const g of hierarchy?.unassignedGroups ?? []) wsName.set(g.id, g.name);

  const parts = targets.map((t) => {
    if (ROLE_LABELS[t.type]) return ROLE_LABELS[t.type];
    if (t.workspaceId) {
      const name = wsName.get(String(t.workspaceId));
      return name ? `${t.type === "grade" ? "Grade" : "Class"}: ${name}` : t.type;
    }
    return t.type;
  });
  return parts.length ? parts.join(", ") : ROLE_LABELS.all;
}
