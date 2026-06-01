import mongoose from "mongoose";
import { ApiError } from "./ApiError.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { getDescendantWorkspaceIds, getTeacherScheduleAccess } from "../services/educationAdminService.js";
import { resolveStudentClassWorkspace } from "../services/studentEducationService.js";

/** Courses available in a typical education workspace (catalog for auto-assignment). */
export const WORKSPACE_COURSE_CATALOG = Object.freeze([
  "Algorithms",
  "Web Development",
  "Databases",
]);

const LEAD_ROLES = new Set(["owner", "admin", "manager"]);

export function hasFullEducationScope(req) {
  // Being in an "implicit" workspace should not automatically grant full scope.
  // Full scope is reserved for department heads / admins (owner|admin|manager).
  // Otherwise teachers should only see their own courses/exams/timetable.
  if (req.isWorkspaceImplicit) return false;
  const role = req.workspaceAccess?.workspaceRole;
  return LEAD_ROLES.has(role);
}

/** null = all courses; string[] = restricted list (may be empty). */
export function getTeachingCourses(req) {
  if (hasFullEducationScope(req)) return null;
  const raw = req.workspaceAccess?.teachingCourses;
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((c) => String(c).trim()).filter(Boolean))];
}

export function assertCourseAllowed(req, courseName) {
  const allowed = getTeachingCourses(req);
  if (allowed === null) return;
  const course = String(courseName ?? "").trim();
  if (!course || !allowed.includes(course)) {
    throw ApiError.forbidden(
      allowed.length
        ? `You are not assigned to teach "${course}". Your courses: ${allowed.join(", ")}`
        : "No teaching courses are assigned to your account."
    );
  }
}

function scopedByCreator(scope, req) {
  return { ...scope, createdBy: req.user._id };
}

export function assignmentFilter(scope, req) {
  if (hasFullEducationScope(req)) return { ...scope };
  const courses = getTeachingCourses(req);
  if (!courses.length) return scopedByCreator(scope, req);
  return { ...scope, course: { $in: courses } };
}

export function examFilter(scope, req) {
  if (hasFullEducationScope(req)) return { ...scope };
  const courses = getTeachingCourses(req);
  // Teachers should still see department-head exams explicitly assigned to them,
  // even when their teachingCourses list is empty/unconfigured.
  const teacherAssigned = { ...scope, teacherUserId: req.user._id };
  const createdByMe = scopedByCreator(scope, req);
  if (!courses.length) return { $or: [teacherAssigned, createdByMe] };
  return { $or: [{ ...scope, subject: { $in: courses } }, teacherAssigned, createdByMe] };
}

/** Workspace ids for this hub: anchor + all descendant classes/groups (string ids from DB). */
export async function subtreeWorkspaceObjectIds(scope) {
  const ids = await getDescendantWorkspaceIds(scope.workspaceId, scope.tenantId);
  return ids.map((id) => new mongoose.Types.ObjectId(id));
}

/**
 * Exams often live on a child group workspace while the teacher URL is the department.
 * Same permission rules as examFilter, but workspaceId matches any workspace in the subtree.
 */
export async function examFilterAsync(scope, req) {
  const oids = await subtreeWorkspaceObjectIds(scope);
  const base = { tenantId: scope.tenantId, workspaceId: { $in: oids } };
  if (hasFullEducationScope(req)) return base;
  const courses = getTeachingCourses(req);
  const teacherAssigned = { ...base, teacherUserId: req.user._id };
  const createdByMe = { ...base, createdBy: req.user._id };
  if (!courses.length) return { $or: [teacherAssigned, createdByMe] };
  return {
    $or: [{ ...base, subject: { $in: courses } }, teacherAssigned, createdByMe],
  };
}

/** Grades for roster students may be stored on child workspaces — match subtree + optional course filter. */
export async function gradeFilterAsync(scope, req, studentIds) {
  const oids = await subtreeWorkspaceObjectIds(scope);
  const base = {
    tenantId: scope.tenantId,
    workspaceId: { $in: oids },
    studentId: { $in: studentIds },
  };
  if (hasFullEducationScope(req)) return base;
  const courses = getTeachingCourses(req);
  if (!courses.length) return base;
  return { ...base, subject: { $in: courses } };
}

export function eventFilter(scope, req) {
  if (hasFullEducationScope(req)) return { ...scope };
  const courses = getTeachingCourses(req);
  if (!courses.length) return scopedByCreator(scope, req);
  return { ...scope, course: { $in: courses } };
}

export function attendanceFilter(scope, req, studentIds) {
  const base = { ...scope, studentId: { $in: studentIds } };
  if (hasFullEducationScope(req)) return base;
  const courses = getTeachingCourses(req);
  if (!courses.length) return base;
  return { ...base, course: { $in: courses } };
}

export function gradeFilter(scope, req, studentIds) {
  const base = { ...scope, studentId: { $in: studentIds } };
  if (hasFullEducationScope(req)) return base;
  const courses = getTeachingCourses(req);
  if (!courses.length) return { ...base, subject: { $in: [] } };
  return { ...base, subject: { $in: courses } };
}

export function studentAssignmentFilter(scope, req) {
  if (hasFullEducationScope(req)) return { ...scope };
  const courses = getTeachingCourses(req);
  if (!courses.length) return { ...scope, course: { $in: [] } };
  return { ...scope, course: { $in: courses } };
}

export function documentFilter(scope, req, studentIds) {
  const base = { ...scope, studentId: { $in: studentIds } };
  if (hasFullEducationScope(req)) return base;
  const courses = getTeachingCourses(req);
  if (!courses.length) return base;
  return { ...base, course: { $in: courses } };
}

export function announcementFilter(scope, req) {
  if (hasFullEducationScope(req)) return { ...scope };
  const courses = getTeachingCourses(req);
  if (!courses.length) return scopedByCreator(scope, req);
  return { ...scope, createdBy: req.user._id };
}

/** Read teaching courses from workspace access (department head assigns these). */
export async function ensureTeachingCoursesAssigned(req) {
  const current = getTeachingCourses(req);
  if (current.length || hasFullEducationScope(req)) return current.length ? current : null;

  const access = await getTeacherScheduleAccess(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
  );
  const fromTree = [...new Set((access?.teachingCourses ?? []).map((c) => String(c).trim()).filter(Boolean))];
  if (fromTree.length) {
    if (req.workspaceAccess?._id && !req.workspaceAccess.teachingCourses?.length) {
      await UserWorkspaceAccess.updateOne(
        { _id: req.workspaceAccess._id },
        { $set: { teachingCourses: fromTree } },
      );
      req.workspaceAccess.teachingCourses = fromTree;
    }
    return fromTree;
  }

  const classCtx = await resolveStudentClassWorkspace(req.user.tenantId, req.workspace._id);
  const schedule = classCtx?.workspace?.schedule ?? [];
  const teacherName = String(req.user.name ?? "")
    .trim()
    .toLowerCase();
  const inferred = new Set();
  for (const slot of schedule) {
    const subject = String(slot.subject ?? slot.title ?? "").trim();
    if (!subject) continue;
    const prof = String(slot.professorName ?? "").trim().toLowerCase();
    if (teacherName && prof && (prof.includes(teacherName) || teacherName.includes(prof))) {
      inferred.add(subject);
    }
  }
  if (inferred.size) {
    const courses = [...inferred];
    if (req.workspaceAccess?._id) {
      await UserWorkspaceAccess.updateOne(
        { _id: req.workspaceAccess._id },
        { $set: { teachingCourses: courses } },
      );
      req.workspaceAccess.teachingCourses = courses;
    }
    return courses;
  }

  return current;
}
