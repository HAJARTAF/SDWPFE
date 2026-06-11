import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { Workspace } from "../models/Workspace.js";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { Conversation } from "../models/Conversation.js";
import { EducationAnnouncement } from "../models/EducationAnnouncement.js";
import { ParentStudentRelation } from "../models/ParentStudentRelation.js";
import { AttendanceRecord } from "../models/AttendanceRecord.js";
import { ClassExam } from "../models/ClassExam.js";
import { EducationGrade } from "../models/EducationGrade.js";
import { ClassAssignment } from "../models/ClassAssignment.js";
import { WorkspaceEvent } from "../models/WorkspaceEvent.js";
import { getSectorDashboardVisibility } from "../utils/sectorDashboard.js";
import { getDefaultResponsibilities } from "../utils/responsibilities.js";
import { DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE } from "../utils/permissions.js";
import { WORKSPACE_ROLES } from "../utils/permissions.js";
import { Tenant } from "../models/Tenant.js";
import { parseExamCoefficient } from "../utils/educationHelpers.js";
import { buildGradesExcelBuffer, parseGradesExcelBuffer } from "../utils/gradeExcel.js";
import {
  getDescendantWorkspaceIds,
  buildHierarchy,
  aggregateAdminStats,
  getGroupDashboard,
  listMembersInWorkspaces,
  listAllParents,
  getAttendanceGradeTree,
  getGroupWeeklyAttendance,
  getClassTimetable,
  updateClassSchedule,
  getTeacherTimetableAdmin,
  updateTeacherTimetableAdmin,
  transferStudentBetweenClasses,
  listPendingGradeValidations,
  listGradesForExcelExport,
  resolveStudentClassEnrollment,
  resolveStudentUserInTenant,
  isStudentInSchoolScope,
} from "../services/educationAdminService.js";
import { EducationRequest } from "../models/EducationRequest.js";
import { StudentNotification } from "../models/StudentNotification.js";
import { ParentNotification } from "../models/ParentNotification.js";
import { TeacherNotification } from "../models/TeacherNotification.js";
import { notifyRequestOutcome, formatRequest } from "../services/educationRequestService.js";
import { ensureEducationDirectConversation } from "../services/educationMessaging.js";
import {
  notifyAnnouncementAudience,
  notifyUserInWorkspace,
  notifyWorkspaceRoleMembers,
} from "../services/educationSyncService.js";
import { ROLES } from "../utils/roles.js";
import {
  parseAudienceTargets,
  assertAudienceTargetsInScope,
  formatAudienceSummary,
} from "../utils/announcementAudience.js";

const ADMIN_ROLES = new Set(["owner", "admin", "manager"]);

/** Education sector allows only these workspace roles. */
const EDUCATION_MEMBER_ROLES = new Set(["student", "teacher", "manager"]);

function assertAdmin(req) {
  if (req.isWorkspaceImplicit) return;
  const role = req.workspaceAccess?.workspaceRole;
  if (ADMIN_ROLES.has(role)) return;
  throw ApiError.forbidden("Administration access required");
}

function assertDeptHead(req) {
  if (req.isWorkspaceImplicit) return;
  if (ADMIN_ROLES.has(req.workspaceAccess?.workspaceRole)) return;
  throw ApiError.forbidden("Department head access required");
}

function assertStructureAdmin(req) {
  assertDeptHead(req);
}

function workspaceScope(req) {
  return { tenantId: req.user.tenantId, workspaceId: req.workspace._id };
}

async function resolveScopeWorkspaceIds(req) {
  return getDescendantWorkspaceIds(req.workspace._id, req.user.tenantId);
}

async function createChildWorkspace(req, { name, description, type, parentWorkspaceId, schedule }) {
  const parent = await Workspace.findOne({
    _id: parentWorkspaceId,
    tenantId: req.user.tenantId,
  });
  if (!parent) throw ApiError.badRequest("Parent workspace not found");

  const ws = await Workspace.create({
    tenantId: req.user.tenantId,
    name,
    description,
    type,
    parentWorkspaceId,
    schedule: schedule ?? [],
    createdBy: req.user._id,
  });

  await Conversation.create({
    tenantId: req.user.tenantId,
    workspaceId: ws._id,
    type: "workspace",
    channelKind: "general",
    name: ws.name,
    participants: [req.user._id],
    createdBy: req.user._id,
  });

  return ws;
}

/** GET /admin/hub */
export async function getAdminHub(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const stats = await aggregateAdminStats(req.user.tenantId, workspaceIds);
  const hierarchy = await buildHierarchy(req.user.tenantId, req.workspace._id);

  const activities = [
    ...stats.recentAnnouncements.map((a) => ({
      type: "announcement",
      title: a.title,
      at: a.createdAt,
    })),
    ...stats.upcomingEvents.slice(0, 3).map((e) => ({
      type: "event",
      title: e.title,
      at: e.startAt,
    })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));

  const statsWithAudience = {
    ...stats,
    recentAnnouncements: stats.recentAnnouncements.map((a) => ({
      ...a,
      audienceSummary: formatAudienceSummary(a, hierarchy),
    })),
  };

  return res.json({
    stats: statsWithAudience,
    hierarchy,
    activities: activities.slice(0, 12),
    workspace: {
      id: String(req.workspace._id),
      name: req.workspace.name,
      type: req.workspace.type,
    },
  });
}

/** GET /admin/hierarchy */
export async function getAdminHierarchy(req, res) {
  assertAdmin(req);
  const hierarchy = await buildHierarchy(req.user.tenantId, req.workspace._id);
  return res.json({ hierarchy });
}

/** POST /admin/grades */
export async function createGradeLevel(req, res) {
  assertStructureAdmin(req);
  const { name, description } = req.body;
  if (!name?.trim()) throw ApiError.badRequest("name is required");
  const ws = await createChildWorkspace(req, {
    name: name.trim(),
    description,
    type: "grade",
    parentWorkspaceId: req.workspace._id,
  });
  return res.status(201).json({ grade: ws.toJSON() });
}

/** POST /admin/groups */
export async function createGroup(req, res) {
  assertStructureAdmin(req);
  const { name, description, gradeId, schedule } = req.body;
  if (!name?.trim()) throw ApiError.badRequest("name is required");
  const parentId = gradeId || req.workspace._id;
  if (!mongoose.isValidObjectId(parentId)) throw ApiError.badRequest("Invalid gradeId");

  const ws = await createChildWorkspace(req, {
    name: name.trim(),
    description,
    type: "group",
    parentWorkspaceId: parentId,
    schedule,
  });
  return res.status(201).json({ group: ws.toJSON() });
}

/** GET /admin/groups/:groupId */
export async function getGroupDetail(req, res) {
  assertAdmin(req);
  const dashboard = await getGroupDashboard(req.user.tenantId, req.params.groupId);
  if (!dashboard) throw ApiError.notFound("Group not found");
  return res.json(dashboard);
}

function parseEducationGroupIds(body) {
  const raw = body.groupIds ?? (body.groupId ? [body.groupId] : []);
  const ids = [...new Set((Array.isArray(raw) ? raw : [raw]).map(String).filter(Boolean))];
  if (!ids.length) return [];
  if (ids.some((id) => !mongoose.isValidObjectId(id))) return null;
  return ids;
}

/** Assign an existing user to one class/group workspace. */
async function assignUserToEducationGroup({
  tenantId,
  sector,
  group,
  user,
  workspaceRole,
  teachingCourses,
  invitedBy,
  notifyTitle,
  notifyBody,
}) {
  const access = await UserWorkspaceAccess.findOneAndUpdate(
    { userId: user._id, workspaceId: group._id },
    {
      $setOnInsert: { tenantId, invitedBy },
      $set: {
        workspaceRole,
        permissions: DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[workspaceRole] ?? [],
        dashboardVisibility: getSectorDashboardVisibility(sector, workspaceRole),
        responsibilities: getDefaultResponsibilities(sector, workspaceRole),
        ...(teachingCourses !== undefined ? { teachingCourses } : {}),
      },
    },
    { upsert: true, new: true }
  );

  await Conversation.updateOne(
    { workspaceId: group._id, type: "workspace" },
    { $addToSet: { participants: user._id } }
  );

  await notifyUserInWorkspace({
    tenantId,
    workspaceId: group._id,
    userId: user._id,
    type: "message",
    title: notifyTitle ?? `Added to ${group.name}`,
    body: notifyBody ?? `You were enrolled as ${workspaceRole} by the department.`,
    linkView: workspaceRole === "student" ? "overview" : workspaceRole === "teacher" ? "overview" : "calendar",
  });

  return access;
}

/** POST /admin/groups/:groupId/members */
export async function assignGroupMember(req, res) {
  assertStructureAdmin(req);
  const { userId, workspaceRole, teachingCourses } = req.body;
  if (!userId || !workspaceRole) throw ApiError.badRequest("userId and workspaceRole are required");

  const group = await Workspace.findOne({
    _id: req.params.groupId,
    tenantId: req.user.tenantId,
    type: { $in: ["group", "class"] },
  });
  if (!group) throw ApiError.notFound("Group not found");

  const user = await User.findById(userId);
  if (!user || String(user.tenantId) !== String(req.user.tenantId)) {
    throw ApiError.notFound("User not found");
  }

  const tenant = await Tenant.findById(req.user.tenantId).select("sector");
  const sector = tenant?.sector ?? "education";

  const access = await assignUserToEducationGroup({
    tenantId: req.user.tenantId,
    sector,
    group,
    user,
    workspaceRole,
    teachingCourses,
    invitedBy: req.user._id,
  });

  return res.status(201).json({ access: access.toJSON() });
}

/** POST /admin/people — create account and assign to one or more classes/groups */
export async function createEducationPerson(req, res) {
  assertAdmin(req);
  const { name, email, password, workspaceRole, teachingCourses } = req.body;
  if (!name?.trim() || !email?.trim()) {
    throw ApiError.badRequest("name and email are required");
  }
  if (!workspaceRole) throw ApiError.badRequest("workspaceRole is required");
  if (!EDUCATION_MEMBER_ROLES.has(workspaceRole)) {
    throw ApiError.badRequest("workspaceRole must be student, teacher, or manager (department head)");
  }

  const groupIds = parseEducationGroupIds(req.body);
  if (groupIds === null) {
    throw ApiError.badRequest("Invalid class/group id in groupIds");
  }
  if (!groupIds.length) {
    throw ApiError.badRequest("At least one class or group is required (groupIds)");
  }
  if (workspaceRole !== "teacher" && groupIds.length > 1) {
    throw ApiError.badRequest("Only teachers can be assigned to multiple classes at once");
  }

  const groups = await Workspace.find({
    _id: { $in: groupIds },
    tenantId: req.user.tenantId,
    type: { $in: ["group", "class"] },
  });
  if (groups.length !== groupIds.length) {
    throw ApiError.notFound("One or more classes / groups were not found");
  }
  const groupById = Object.fromEntries(groups.map((g) => [String(g._id), g]));

  const normalizedEmail = String(email).trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
    throw ApiError.badRequest("Invalid email — use a format like name@school.edu");
  }

  let user = await User.findOne({ email: normalizedEmail });
  const isNew = !user;

  if (!user) {
    if (!password || String(password).length < 8) {
      throw ApiError.badRequest("password is required (min 8 characters) for new accounts");
    }
    try {
      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password,
        role: ROLES.CONTRIBUTOR,
        tenantId: req.user.tenantId,
      });
    } catch (err) {
      if (err?.name === "ValidationError" && err.errors?.email) {
        throw ApiError.badRequest(err.errors.email.message || "Invalid email");
      }
      throw err;
    }
  } else if (String(user.tenantId) !== String(req.user.tenantId)) {
    throw ApiError.conflict("This email belongs to another organization");
  } else if (password && String(password).length >= 8) {
    const withPw = await User.findById(user._id).select("+password");
    withPw.password = password;
    await withPw.save();
  }

  const tenant = await Tenant.findById(req.user.tenantId).select("sector");
  const sector = tenant?.sector ?? "education";

  const classNames = groupIds.map((id) => groupById[id].name);
  const accesses = [];
  for (const gid of groupIds) {
    const group = groupById[gid];
    const access = await assignUserToEducationGroup({
      tenantId: req.user.tenantId,
      sector,
      group,
      user,
      workspaceRole,
      teachingCourses,
      invitedBy: req.user._id,
      notifyTitle: isNew ? "Welcome — your account is ready" : "Workspace access updated",
      notifyBody: isNew
        ? `The department created your account for ${group.name}. Sign in with your email.`
        : `You were added to ${group.name} as ${workspaceRole}.`,
    });
    accesses.push(access);
  }

  return res.status(201).json({
    user: { id: String(user._id), name: user.name, email: user.email },
    access: accesses[0]?.toJSON(),
    accesses: accesses.map((a) => a.toJSON()),
    assignedGroups: classNames,
    created: isNew,
  });
}

/** PATCH /admin/people/:userId/password — department resets forgotten password */
export async function resetEducationPersonPassword(req, res) {
  assertDeptHead(req);
  const { newPassword } = req.body;
  if (!newPassword || String(newPassword).length < 8) {
    throw ApiError.badRequest("newPassword must be at least 8 characters");
  }

  const user = await User.findOne({
    _id: req.params.userId,
    tenantId: req.user.tenantId,
  }).select("+password");
  if (!user) throw ApiError.notFound("User not found");

  user.password = newPassword;
  await user.save();

  const access = await UserWorkspaceAccess.findOne({
    tenantId: req.user.tenantId,
    userId: user._id,
  })
    .sort({ updatedAt: -1 })
    .lean();

  const wsId = access?.workspaceId ?? req.workspace._id;
  await notifyUserInWorkspace({
    tenantId: req.user.tenantId,
    workspaceId: wsId,
    userId: user._id,
    type: "message",
    title: "Password updated",
    body: "Your sign-in password was reset by the department. Use the new password your office gave you.",
    linkView: "overview",
  });

  return res.json({ ok: true });
}

/** GET /admin/students */
export async function listAdminStudents(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const rows = await listMembersInWorkspaces(req.user.tenantId, workspaceIds, "student");
  const q = req.query.q?.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (r) => r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)
      )
    : rows;

  const wsDocs = await Workspace.find({ _id: { $in: workspaceIds } }).select("name type").lean();
  const wsName = Object.fromEntries(wsDocs.map((w) => [String(w._id), w.name]));

  const students = [];
  const seen = new Set();
  for (const r of filtered) {
    const key = String(r.userId);
    if (seen.has(key) || !mongoose.isValidObjectId(key)) continue;

    const userExists = await User.findById(key).select("_id name").lean();
    if (!userExists) continue;
    seen.add(key);

    let ctx = await resolveStudentClassEnrollment(
      req.user.tenantId,
      r.userId,
      r.workspaceId,
      { autoEnroll: false }
    );
    if (!ctx) {
      ctx = await resolveStudentClassEnrollment(req.user.tenantId, r.userId, null, {
        autoEnroll: false,
      });
    }

    students.push({
      ...r,
      userId: key,
      workspaceId: ctx ? String(ctx.group._id) : "",
      groupName: ctx?.group?.name ?? wsName[r.workspaceId] ?? "Not in a class yet",
      active: true,
      inClass: Boolean(ctx),
    });
  }

  return res.json({ students });
}

/** GET /admin/teachers */
export async function listAdminTeachers(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const rows = await listMembersInWorkspaces(req.user.tenantId, workspaceIds, "teacher");
  const q = req.query.q?.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (r) => r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)
      )
    : rows;

  const wsDocs = await Workspace.find({ _id: { $in: workspaceIds } }).select("name type").lean();
  const wsById = Object.fromEntries(wsDocs.map((w) => [String(w._id), w]));
  const isClassGroup = (id) => {
    const t = wsById[String(id)]?.type;
    return t === "group" || t === "class";
  };

  const groupsByUser = {};
  const workspaceIdsByUser = {};
  for (const r of filtered) {
    const key = String(r.userId);
    const rowWorkspaceId = String(r.workspaceId);
    if (!isClassGroup(rowWorkspaceId)) continue;
    const gName = wsById[rowWorkspaceId]?.name ?? "—";
    if (!groupsByUser[key]) groupsByUser[key] = [];
    if (!groupsByUser[key].includes(gName)) groupsByUser[key].push(gName);
    if (!workspaceIdsByUser[key]) workspaceIdsByUser[key] = [];
    if (!workspaceIdsByUser[key].includes(rowWorkspaceId)) {
      workspaceIdsByUser[key].push(rowWorkspaceId);
    }
  }

  const seen = new Set();
  const teachers = [];
  let rowIndex = 0;
  for (const r of filtered) {
    const key = String(r.userId);
    const rowWorkspaceId = String(r.workspaceId);
    if (seen.has(key)) continue;
    seen.add(key);
    const assignedGroups = groupsByUser[key] ?? [];
    teachers.push({
      ...r,
      userId: key,
      workspaceId: workspaceIdsByUser[key]?.[0] ?? rowWorkspaceId,
      workspaceIds: workspaceIdsByUser[key] ?? [],
      assignedGroups,
      assignedGroupIds: workspaceIdsByUser[key] ?? [],
      status: rowIndex % 4 === 0 ? "away" : "online",
      workload: assignedGroups.length,
      teachingCourses: r.teachingCourses,
    });
    rowIndex += 1;
  }

  return res.json({ teachers });
}

/** GET /admin/parents */
export async function listAdminParents(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const parents = await listAllParents(req.user.tenantId, workspaceIds);
  const studentIds = [...new Set(parents.map((p) => p.studentUserId))];
  const students = studentIds.length
    ? await User.find({ _id: { $in: studentIds } }).select("name").lean()
    : [];
  const studentName = Object.fromEntries(students.map((s) => [String(s._id), s.name]));

  return res.json({
    parents: parents.map((p) => ({
      ...p,
      studentName: studentName[p.studentUserId] ?? "Student",
    })),
  });
}

async function ensureWorkspaceConversation(tenantId, workspaceId, userId, name, createdBy) {
  const existing = await Conversation.findOne({ tenantId, workspaceId, type: "workspace" });
  if (existing) {
    await Conversation.updateOne({ _id: existing._id }, { $addToSet: { participants: userId } });
    return existing;
  }
  return Conversation.create({
    tenantId,
    workspaceId,
    type: "workspace",
    channelKind: "general",
    name: name ?? "Class",
    participants: [userId, createdBy].filter(Boolean),
    createdBy,
  });
}

/** POST /admin/parents — create parent account, enroll in class, link to student */
export async function createParentForStudent(req, res) {
  assertAdmin(req);
  const {
    name,
    email,
    password,
    studentUserId,
    groupId,
    relationship,
    contactPhone,
    emergencyContact,
    address,
  } = req.body;

  if (!name?.trim() || !email?.trim()) {
    throw ApiError.badRequest("Parent name and email are required");
  }
  if (!studentUserId || !mongoose.isValidObjectId(studentUserId)) {
    throw ApiError.badRequest("studentUserId is required");
  }
  if (!groupId || !mongoose.isValidObjectId(groupId)) {
    throw ApiError.badRequest("groupId (class) is required");
  }
  if (String(studentUserId) === String(groupId)) {
    throw ApiError.badRequest(
      "Invalid student selection. Choose a student from the dropdown, not a class or workspace id."
    );
  }

  const scopeWorkspaceIds = await resolveScopeWorkspaceIds(req);
  const inScope = await isStudentInSchoolScope(
    req.user.tenantId,
    scopeWorkspaceIds,
    studentUserId
  );
  if (!inScope) {
    throw ApiError.notFound(
      "Student not found in this school. Add the student under Students (pick a class), then try again."
    );
  }

  const classCtx = await resolveStudentClassEnrollment(
    req.user.tenantId,
    studentUserId,
    groupId,
    { invitedBy: req.user._id, autoEnroll: true }
  );
  if (!classCtx) {
    throw ApiError.badRequest(
      "No class workspace found. Create a class under Grades & groups, select it in the form, then try again."
    );
  }
  const group = classCtx.group;

  const resolved = await resolveStudentUserInTenant(req.user.tenantId, studentUserId, {
    scopeWorkspaceIds,
  });
  if (!resolved) {
    throw ApiError.notFound(
      "Student not found in this school. Add the student under Students (pick a class), then try again."
    );
  }
  const student = resolved.student;

  const normalizedEmail = String(email).trim().toLowerCase();
  let parent = await User.findOne({ email: normalizedEmail });
  const isNew = !parent;

  if (!parent) {
    if (!password || String(password).length < 8) {
      throw ApiError.badRequest("password is required (min 8 characters) for new parent accounts");
    }
    parent = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: ROLES.CONTRIBUTOR,
      tenantId: req.user.tenantId,
    });
  } else if (String(parent.tenantId) !== String(req.user.tenantId)) {
    throw ApiError.conflict("This email belongs to another organization");
  } else if (password && String(password).length >= 8) {
    const withPw = await User.findById(parent._id).select("+password");
    withPw.password = password;
    await withPw.save();
  } else if (name?.trim()) {
    parent.name = name.trim();
    await parent.save();
  }

  const tenant = await Tenant.findById(req.user.tenantId).select("sector");
  const sector = tenant?.sector ?? "education";

  await UserWorkspaceAccess.findOneAndUpdate(
    { userId: parent._id, workspaceId: group._id },
    {
      $setOnInsert: { tenantId: req.user.tenantId, invitedBy: req.user._id },
      $set: {
        workspaceRole: WORKSPACE_ROLES.VIEWER,
        permissions: DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[WORKSPACE_ROLES.VIEWER] ?? [],
        dashboardVisibility: getSectorDashboardVisibility(sector, WORKSPACE_ROLES.VIEWER),
        responsibilities: getDefaultResponsibilities(sector, WORKSPACE_ROLES.VIEWER),
      },
    },
    { upsert: true, new: true }
  );

  await Conversation.updateOne(
    { workspaceId: group._id, type: "workspace" },
    { $addToSet: { participants: parent._id } }
  );

  const rel = await ParentStudentRelation.findOneAndUpdate(
    {
      tenantId: req.user.tenantId,
      workspaceId: group._id,
      parentUserId: parent._id,
      studentUserId,
    },
    {
      tenantId: req.user.tenantId,
      workspaceId: group._id,
      parentUserId: parent._id,
      studentUserId,
      relationship: relationship ?? "Parent",
      contactEmail: normalizedEmail,
      contactPhone,
      emergencyContact,
      address,
    },
    { upsert: true, new: true }
  );

  try {
    await ensureEducationDirectConversation({
      tenantId: req.user.tenantId,
      workspaceId: group._id,
      participantIds: [studentUserId, parent._id],
      channelKind: "dm_student_parent",
      linkedStudentId: studentUserId,
      name: `${student.name} · ${parent.name}`,
      createdBy: req.user._id,
    });
  } catch (err) {
    console.warn("[admin] parent dm thread:", err?.message);
  }

  try {
    await ParentNotification.create({
      tenantId: req.user.tenantId,
      workspaceId: group._id,
      parentUserId: parent._id,
      studentId: studentUserId,
      type: "message",
      title: isNew ? "Parent account ready" : "Linked to your child",
      body: isNew
        ? `Sign in with ${normalizedEmail} to view ${student.name} in ${group.name}.`
        : `You are now linked to ${student.name}.`,
      linkView: "overview",
    });
  } catch (err) {
    console.warn("[admin] parent notification:", err?.message);
  }

  try {
    await StudentNotification.create({
      tenantId: req.user.tenantId,
      workspaceId: group._id,
      studentId: studentUserId,
      type: "message",
      title: "Parent linked to your profile",
      body: `${parent.name} (${normalizedEmail}) was added by the department.`,
      linkView: "family",
    });
  } catch (err) {
    console.warn("[admin] student notification:", err?.message);
  }

  try {
    const teachers = await UserWorkspaceAccess.find({
      tenantId: req.user.tenantId,
      workspaceId: group._id,
      workspaceRole: "teacher",
    }).lean();
    if (teachers.length) {
      await TeacherNotification.insertMany(
        teachers.map((t) => ({
          tenantId: req.user.tenantId,
          workspaceId: group._id,
          teacherId: t.userId,
          type: "message",
          title: "New parent on file",
          body: `${parent.name} linked to ${student.name}.`,
          linkView: "students",
        }))
      );
    }
  } catch (err) {
    console.warn("[admin] teacher notification:", err?.message);
  }

  return res.status(201).json({
    parent: { id: String(parent._id), name: parent.name, email: parent.email },
    student: { id: String(student._id), name: student.name },
    relation: rel.toJSON(),
    className: group.name,
    classId: String(group._id),
    created: isNew,
    studentAutoEnrolled: classCtx.autoEnrolled,
  });
}

/** POST /admin/parents/link */
export async function linkParentStudent(req, res) {
  assertStructureAdmin(req);
  const {
    parentUserId,
    studentUserId,
    workspaceId,
    relationship,
    contactEmail,
    contactPhone,
    emergencyContact,
    address,
  } = req.body;
  if (!parentUserId || !studentUserId) {
    throw ApiError.badRequest("parentUserId and studentUserId are required");
  }
  const wsId = workspaceId || req.workspace._id;
  const rel = await ParentStudentRelation.findOneAndUpdate(
    { tenantId: req.user.tenantId, workspaceId: wsId, parentUserId, studentUserId },
    {
      tenantId: req.user.tenantId,
      workspaceId: wsId,
      parentUserId,
      studentUserId,
      relationship: relationship ?? "Parent",
      contactEmail,
      contactPhone,
      emergencyContact,
      address,
    },
    { upsert: true, new: true }
  );

  const student = await User.findById(studentUserId).select("name");
  const parent = await User.findById(parentUserId).select("name email");

  await ensureEducationDirectConversation({
    tenantId: req.user.tenantId,
    workspaceId: wsId,
    participantIds: [studentUserId, parentUserId],
    channelKind: "dm_student_parent",
    linkedStudentId: studentUserId,
    name: `${student?.name ?? "Student"} · ${parent?.name ?? "Parent"}`,
    createdBy: req.user._id,
  });

  await notifyUserInWorkspace({
    tenantId: req.user.tenantId,
    workspaceId: wsId,
    userId: parentUserId,
    type: "message",
    title: "Linked to your child",
    body: `You are linked to ${student?.name ?? "your student"} in this class.`,
    linkView: "overview",
  });

  await StudentNotification.create({
    tenantId: req.user.tenantId,
    workspaceId: wsId,
    studentId: studentUserId,
    type: "message",
    title: "Parent linked",
    body: `${parent?.name ?? "A parent"} was linked to your profile.`,
    linkView: "family",
  });

  await notifyWorkspaceRoleMembers({
    tenantId: req.user.tenantId,
    workspaceId: wsId,
    roles: ["teacher"],
    type: "message",
    title: "Family link updated",
    body: "A parent was linked to a student by the department.",
    linkView: "students",
  });

  return res.status(201).json({ relation: rel.toJSON() });
}

/** PATCH /admin/parents/:relationId */
export async function updateParentLink(req, res) {
  assertStructureAdmin(req);
  const rel = await ParentStudentRelation.findOne({
    _id: req.params.relationId,
    tenantId: req.user.tenantId,
  });
  if (!rel) throw ApiError.notFound("Parent link not found");

  const { relationship, contactEmail, contactPhone, emergencyContact, address } = req.body;
  if (relationship !== undefined) rel.relationship = relationship;
  if (contactEmail !== undefined) rel.contactEmail = contactEmail;
  if (contactPhone !== undefined) rel.contactPhone = contactPhone;
  if (emergencyContact !== undefined) rel.emergencyContact = emergencyContact;
  if (address !== undefined) rel.address = address;
  await rel.save();

  return res.json({ relation: rel.toJSON() });
}

/** GET /admin/timetable?groupId= */
export async function getAdminTimetable(req, res) {
  assertAdmin(req);
  const groupId = req.query.groupId;
  if (!groupId) throw ApiError.badRequest("groupId is required");
  const timetable = await getClassTimetable(req.user.tenantId, groupId);
  if (!timetable) throw ApiError.notFound("Class not found");
  return res.json(timetable);
}

/** PATCH /admin/groups/:groupId/schedule */
export async function updateGroupSchedule(req, res) {
  assertDeptHead(req);
  const group = await Workspace.findOne({
    _id: req.params.groupId,
    tenantId: req.user.tenantId,
    type: { $in: ["group", "class"] },
  });
  if (!group) throw ApiError.notFound("Class not found");

  const updated = await updateClassSchedule(
    req.user.tenantId,
    req.params.groupId,
    req.body.schedule
  );
  if (!updated) throw ApiError.badRequest("Could not update schedule");

  await notifyWorkspaceRoleMembers({
    tenantId: req.user.tenantId,
    workspaceId: group._id,
    roles: ["student", "teacher"],
    type: "timetable",
    title: `Timetable updated: ${group.name}`,
    body: "The official class schedule was changed by the department.",
    linkView: "calendar",
  });

  return res.json({
    groupId: String(updated._id),
    schedule: updated.schedule ?? [],
  });
}

/** GET /admin/teacher-timetable?teacherId= */
export async function getAdminTeacherTimetable(req, res) {
  assertAdmin(req);
  const teacherId = req.query.teacherId;
  if (!teacherId) throw ApiError.badRequest("teacherId is required");
  const data = await getTeacherTimetableAdmin(
    req.user.tenantId,
    req.workspace._id,
    teacherId
  );
  if (!data) throw ApiError.notFound("Teacher not found");
  return res.json(data);
}

/** PATCH /admin/teachers/:teacherId/timetable */
export async function updateAdminTeacherTimetable(req, res) {
  assertDeptHead(req);
  const teacherId = req.params.teacherId;
  const user = await User.findById(teacherId);
  if (!user || String(user.tenantId) !== String(req.user.tenantId)) {
    throw ApiError.notFound("Teacher not found");
  }

  const tenant = await Tenant.findById(req.user.tenantId).select("sector").lean();
  const result = await updateTeacherTimetableAdmin(
    req.user.tenantId,
    req.workspace._id,
    teacherId,
    req.body.schedule,
    { invitedBy: req.user._id, sector: tenant?.sector ?? "education" }
  );
  if (!result) throw ApiError.badRequest("Could not update professor timetable");

  await notifyUserInWorkspace({
    tenantId: req.user.tenantId,
    workspaceId: result.accessWorkspaceId ?? req.workspace._id,
    userId: teacherId,
    type: "timetable",
    title: "Your teaching timetable was updated",
    body: "The department head published an updated schedule for your courses.",
    linkView: "calendar",
  });

  return res.json(result);
}

/** PATCH /admin/groups/:groupId */
export async function updateGroup(req, res) {
  assertDeptHead(req);
  const group = await Workspace.findOne({
    _id: req.params.groupId,
    tenantId: req.user.tenantId,
    type: { $in: ["group", "class", "grade"] },
  });
  if (!group) throw ApiError.notFound("Workspace not found");

  const { name, description, archived } = req.body;
  if (name?.trim()) group.name = name.trim();
  if (description !== undefined) group.description = description;
  if (archived === true) group.archivedAt = new Date();
  if (archived === false) group.archivedAt = null;
  await group.save();

  return res.json({ group: group.toJSON() });
}

/** DELETE /admin/groups/:groupId — archive a class/group (soft delete) */
export async function deleteGroup(req, res) {
  assertStructureAdmin(req);
  const group = await Workspace.findOne({
    _id: req.params.groupId,
    tenantId: req.user.tenantId,
    type: { $in: ["group", "class"] },
    archivedAt: null,
  });
  if (!group) throw ApiError.notFound("Group not found");

  group.archivedAt = new Date();
  await group.save();

  return res.json({ ok: true, group: group.toJSON() });
}

/** POST /admin/students/transfer */
export async function transferStudent(req, res) {
  assertDeptHead(req);
  const { userId, fromWorkspaceId, toWorkspaceId } = req.body;
  if (!userId || !fromWorkspaceId || !toWorkspaceId) {
    throw ApiError.badRequest("userId, fromWorkspaceId, and toWorkspaceId are required");
  }

  const result = await transferStudentBetweenClasses({
    tenantId: req.user.tenantId,
    userId,
    fromWorkspaceId,
    toWorkspaceId,
  });
  if (result.error === "not_found") throw ApiError.notFound("Student not found in source class");
  if (result.error === "invalid_target") throw ApiError.badRequest("Invalid target class");

  await notifyUserInWorkspace({
    tenantId: req.user.tenantId,
    workspaceId: toWorkspaceId,
    userId,
    type: "message",
    title: "Class transfer",
    body: "You were moved to another class by the department.",
    linkView: "overview",
  });

  return res.json(result);
}

/** GET /admin/grades/pending */
export async function listPendingGrades(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const grades = await listPendingGradeValidations(req.user.tenantId, workspaceIds);
  return res.json({ grades });
}

function normalizeClassKey(name) {
  return String(name ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

async function buildGradeImportContext(tenantId, workspaceIds) {
  const tenantOid = new mongoose.Types.ObjectId(tenantId);
  const wsOids = workspaceIds.map((id) => new mongoose.Types.ObjectId(id));

  const wsDocs = await Workspace.find({
    _id: { $in: wsOids },
    type: { $in: ["group", "class"] },
  })
    .select("name")
    .lean();
  const classByName = new Map();
  for (const w of wsDocs) {
    classByName.set(normalizeClassKey(w.name), { id: String(w._id), name: w.name });
  }

  const studentAccesses = await UserWorkspaceAccess.find({
    tenantId: tenantOid,
    workspaceId: { $in: wsOids },
    workspaceRole: "student",
  })
    .select("userId workspaceId")
    .lean();

  const studentIds = [...new Set(studentAccesses.map((a) => String(a.userId)))];
  const users = studentIds.length
    ? await User.find({ _id: { $in: studentIds }, tenantId: tenantOid }).select("name email").lean()
    : [];
  const userById = Object.fromEntries(users.map((u) => [String(u._id), u]));
  const userByEmail = new Map(
    users.map((u) => [String(u.email ?? "").trim().toLowerCase(), u]),
  );

  const studentsByClass = new Map();
  for (const access of studentAccesses) {
    const classId = String(access.workspaceId);
    const userId = String(access.userId);
    if (!studentsByClass.has(classId)) studentsByClass.set(classId, new Set());
    studentsByClass.get(classId).add(userId);
  }

  return { classByName, userById, userByEmail, studentsByClass, wsOids };
}

function resolveImportedGradeRow(raw, ctx) {
  const errors = [];
  const { classByName, userByEmail, userById, studentsByClass } = ctx;

  const className = raw.className?.trim();
  const classEntry = className ? classByName.get(normalizeClassKey(className)) : null;
  if (!classEntry) {
    errors.push(className ? `Class "${className}" not found` : "Class is required");
  }

  let student = null;
  if (raw.studentEmail) {
    student = userByEmail.get(raw.studentEmail) ?? null;
    if (!student) errors.push(`Student email "${raw.studentEmail}" not found`);
  } else if (raw.studentName) {
    const targetName = normalizeClassKey(raw.studentName);
    const candidates = Object.values(userById).filter(
      (u) => normalizeClassKey(u.name) === targetName,
    );
    if (candidates.length === 1) student = candidates[0];
    else if (candidates.length > 1) errors.push(`Multiple students named "${raw.studentName}"`);
    else errors.push(`Student "${raw.studentName}" not found`);
  } else {
    errors.push("Student email or name is required");
  }

  if (student && classEntry) {
    const inClass = studentsByClass.get(classEntry.id)?.has(String(student._id));
    if (!inClass) {
      errors.push(`Student is not enrolled in class "${classEntry.name}"`);
    }
  }

  const title = raw.title?.trim();
  const subject = raw.subject?.trim();
  if (!title) errors.push("Exam title is required");
  if (!subject) errors.push("Subject is required");

  const gradeVal = raw.gradeRaw === "" ? NaN : Number(raw.gradeRaw);
  const maxGradeVal = raw.maxGradeRaw === "" ? 20 : Number(raw.maxGradeRaw);
  if (!Number.isFinite(gradeVal)) errors.push("Grade must be a number");
  if (!Number.isFinite(maxGradeVal) || maxGradeVal < 1) {
    errors.push("Max grade must be at least 1");
  }
  if (Number.isFinite(gradeVal) && Number.isFinite(maxGradeVal) && gradeVal > maxGradeVal) {
    errors.push("Grade cannot exceed max grade");
  }

  let coefficient = 1;
  try {
    coefficient = parseExamCoefficient(raw.coefficientRaw, { required: false });
  } catch (err) {
    errors.push(err.message);
  }

  return {
    rowNumber: raw.rowNumber,
    gradeId: raw.gradeId || undefined,
    studentEmail: student?.email ?? raw.studentEmail ?? "",
    studentName: student?.name ?? raw.studentName ?? "",
    studentId: student ? String(student._id) : undefined,
    className: classEntry?.name ?? className ?? "",
    workspaceId: classEntry?.id,
    subject: subject ?? "",
    title: title ?? "",
    grade: Number.isFinite(gradeVal) ? gradeVal : 0,
    maxGrade: Number.isFinite(maxGradeVal) ? maxGradeVal : 20,
    coefficient,
    comment: raw.comment ?? "",
    valid: errors.length === 0,
    errors,
  };
}

/** GET /admin/grades/export — download grades as Excel */
export async function exportAdminGradesExcel(req, res) {
  assertDeptHead(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const rows = await listGradesForExcelExport(req.user.tenantId, workspaceIds);
  const buffer = buildGradesExcelBuffer(rows);
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader("Content-Disposition", `attachment; filename="grades-${stamp}.xlsx"`);
  return res.send(buffer);
}

/** POST /admin/grades/import/preview — parse uploaded Excel and return preview rows */
export async function previewImportAdminGrades(req, res) {
  assertDeptHead(req);
  if (!req.file?.buffer?.length) {
    throw ApiError.badRequest("Excel file is required (field name: file)");
  }

  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const ctx = await buildGradeImportContext(req.user.tenantId, workspaceIds);
  const rawRows = parseGradesExcelBuffer(req.file.buffer);
  if (!rawRows.length) {
    throw ApiError.badRequest("No grade rows found in the spreadsheet");
  }

  const rows = rawRows.map((raw) => resolveImportedGradeRow(raw, ctx));
  const validCount = rows.filter((r) => r.valid).length;

  return res.json({
    rows,
    summary: {
      total: rows.length,
      valid: validCount,
      invalid: rows.length - validCount,
    },
  });
}

/** POST /admin/grades/import/apply — save valid imported rows as pending validation */
export async function applyImportAdminGrades(req, res) {
  assertDeptHead(req);
  const inputRows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (!inputRows.length) throw ApiError.badRequest("rows array is required");

  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const scopeSet = new Set(workspaceIds.map(String));
  const ctx = await buildGradeImportContext(req.user.tenantId, workspaceIds);
  const teacherName = req.user.name ?? "Administration";

  let saved = 0;
  const skipped = [];
  const results = [];

  for (const input of inputRows) {
    const resolved = resolveImportedGradeRow(
      {
        rowNumber: input.rowNumber ?? 0,
        gradeId: input.gradeId ?? "",
        studentEmail: input.studentEmail ?? "",
        studentName: input.studentName ?? "",
        className: input.className ?? "",
        subject: input.subject ?? "",
        title: input.title ?? "",
        gradeRaw: input.grade != null ? String(input.grade) : "",
        maxGradeRaw: input.maxGrade != null ? String(input.maxGrade) : "",
        coefficientRaw: input.coefficient != null ? String(input.coefficient) : "",
        comment: input.comment ?? "",
      },
      ctx,
    );

    if (!resolved.valid) {
      skipped.push({ rowNumber: resolved.rowNumber, errors: resolved.errors });
      continue;
    }

    const setFields = {
      workspaceId: resolved.workspaceId,
      studentId: resolved.studentId,
      subject: resolved.subject,
      title: resolved.title,
      kind: "exam",
      grade: resolved.grade,
      maxGrade: resolved.maxGrade,
      coefficient: resolved.coefficient,
      comment: resolved.comment,
      teacherName,
      term: "semester2",
      publishedAt: null,
      visibleToStudent: false,
      validationStatus: "pending",
      submittedForValidationAt: new Date(),
    };

    let doc;
    if (resolved.gradeId && mongoose.isValidObjectId(resolved.gradeId)) {
      doc = await EducationGrade.findOneAndUpdate(
        {
          _id: resolved.gradeId,
          tenantId: req.user.tenantId,
          workspaceId: { $in: workspaceIds },
        },
        { $set: setFields },
        { new: true },
      );
      if (!doc) {
        skipped.push({ rowNumber: resolved.rowNumber, errors: ["Grade ID not found in this department"] });
        continue;
      }
    } else {
      doc = await EducationGrade.findOneAndUpdate(
        {
          tenantId: req.user.tenantId,
          workspaceId: resolved.workspaceId,
          studentId: resolved.studentId,
          title: resolved.title,
          subject: resolved.subject,
        },
        { $set: setFields },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
    }

    if (!scopeSet.has(String(doc.workspaceId))) {
      skipped.push({ rowNumber: resolved.rowNumber, errors: ["Grade outside department scope"] });
      continue;
    }

    saved += 1;
    results.push({ id: String(doc._id), rowNumber: resolved.rowNumber });
  }

  return res.json({ saved, skipped, results });
}

/** GET /admin/attendance */
export async function getAdminAttendance(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const scope = {
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
  };
  const records = await AttendanceRecord.find(scope).sort({ date: -1 }).limit(500).lean();
  const byCourse = {};
  for (const r of records) {
    if (!byCourse[r.course]) byCourse[r.course] = { present: 0, total: 0 };
    byCourse[r.course].total += 1;
    if (r.status === "present" || r.status === "excused") byCourse[r.course].present += 1;
  }
  const courseComparison = Object.entries(byCourse).map(([course, v]) => ({
    course,
    rate: v.total ? Math.round((v.present / v.total) * 1000) / 10 : 0,
  }));

  const risky = records
    .filter((r) => r.status === "absent")
    .slice(0, 20)
    .map((r) => ({
      studentId: String(r.studentId),
      course: r.course,
      date: r.date,
      note: r.note,
    }));

  return res.json({ records, courseComparison, riskyAlerts: risky });
}

/** GET /admin/exams */
export async function getAdminExams(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const scope = {
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
  };
  const [exams, grades] = await Promise.all([
    ClassExam.find(scope).sort({ scheduledAt: -1 }).lean(),
    EducationGrade.find(scope).lean(),
  ]);

  const failing = grades.filter((g) => g.maxGrade > 0 && Number(g.grade) / Number(g.maxGrade) < 0.5);
  const top = [...grades]
    .filter((g) => g.maxGrade > 0)
    .sort((a, b) => Number(b.grade) / Number(b.maxGrade) - Number(a.grade) / Number(a.maxGrade))
    .slice(0, 10);

  return res.json({
    exams: exams.map((e) => ({ ...e, id: String(e._id) })),
    failingStudents: failing.length,
    topPerformers: top.map((g) => ({
      studentId: String(g.studentId),
      subject: g.subject,
      grade: g.grade,
      maxGrade: g.maxGrade,
    })),
    gradingProgress: exams.filter((e) => e.status === "grading").length,
  });
}

/** GET /admin/analytics */
export async function getAdminAnalytics(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const stats = await aggregateAdminStats(req.user.tenantId, workspaceIds);
  const scope = {
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
  };

  const records = await AttendanceRecord.find(scope).lean();
  const byMonth = {};
  for (const r of records) {
    const m = new Date(r.date).toISOString().slice(0, 7);
    if (!byMonth[m]) byMonth[m] = { present: 0, total: 0 };
    byMonth[m].total += 1;
    if (r.status === "present" || r.status === "excused") byMonth[m].present += 1;
  }
  const attendanceTrend = Object.entries(byMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      label: month,
      value: v.total ? Math.round((v.present / v.total) * 100) : 0,
    }));

  const assignments = await ClassAssignment.find(scope).lean();
  const completionRate = stats.pendingSubmissions
    ? Math.max(0, 100 - stats.pendingSubmissions)
    : 72;

  return res.json({
    overview: stats,
    attendanceTrend,
    performanceBySubject: await performanceBySubject(scope),
    teacherWorkload: await teacherWorkload(req.user.tenantId, workspaceIds),
    assignmentCompletion: completionRate,
    engagementScore: stats.averagePerformance ?? 0,
  });
}

async function performanceBySubject(scope) {
  const grades = await EducationGrade.find(scope).lean();
  const bySubject = {};
  for (const g of grades) {
    if (!g.subject || !g.maxGrade) continue;
    if (!bySubject[g.subject]) bySubject[g.subject] = [];
    bySubject[g.subject].push((Number(g.grade) / Number(g.maxGrade)) * 100);
  }
  return Object.entries(bySubject).map(([subject, vals]) => ({
    subject,
    average: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10,
  }));
}

async function teacherWorkload(tenantId, workspaceIds) {
  const rows = await listMembersInWorkspaces(tenantId, workspaceIds, "teacher");
  const byTeacher = {};
  for (const r of rows) {
    if (!byTeacher[r.userId]) byTeacher[r.userId] = { name: r.name, groups: 0, courses: new Set() };
    byTeacher[r.userId].groups += 1;
    for (const c of r.teachingCourses ?? []) byTeacher[r.userId].courses.add(c);
  }
  return Object.entries(byTeacher).map(([id, v]) => ({
    teacherId: id,
    name: v.name,
    groups: v.groups,
    courses: v.courses.size,
  }));
}

/** POST /admin/announcements */
export async function createAdminAnnouncement(req, res) {
  assertAdmin(req);
  const scope = workspaceScope(req);
  const { title, content, pinned, audience, targetGradeId, targetGroupId } = req.body;
  if (!title || !content) throw ApiError.badRequest("title and content are required");

  const audienceTargets = parseAudienceTargets(req.body);
  await assertAudienceTargetsInScope(
    String(req.user.tenantId),
    String(req.workspace._id),
    audienceTargets
  );

  const legacyGrade =
    audienceTargets.find((t) => t.type === "grade")?.workspaceId ?? targetGradeId ?? null;
  const legacyGroup =
    audienceTargets.find((t) => t.type === "group")?.workspaceId ?? targetGroupId ?? null;
  let legacyAudience = audience ?? "all";
  if (audienceTargets.some((t) => t.type === "all")) legacyAudience = "all";
  else if (legacyGroup) legacyAudience = "group";
  else if (legacyGrade) legacyAudience = "grade";
  else {
    const roleTarget = audienceTargets.find((t) =>
      ["students", "teachers", "parents", "managers"].includes(t.type)
    );
    if (roleTarget) legacyAudience = roleTarget.type;
  }

  const doc = await EducationAnnouncement.create({
    ...scope,
    createdBy: req.user._id,
    title,
    content,
    pinned: !!pinned,
    audience: legacyAudience,
    targetGradeId: legacyGrade || null,
    targetGroupId: legacyGroup || null,
    audienceTargets,
  });

  await notifyAnnouncementAudience({
    tenantId: req.user.tenantId,
    schoolRootWorkspaceId: req.workspace._id,
    targets: audienceTargets,
    title: `Announcement: ${title}`,
    body: content.slice(0, 200),
    linkView: "announcements",
  });

  return res.status(201).json(doc);
}

/** GET /admin/calendar */
export async function getAdminCalendar(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const events = await WorkspaceEvent.find({
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
  })
    .sort({ startAt: 1 })
    .limit(200)
    .lean();
  return res.json({ events: events.map((e) => ({ ...e, id: String(e._id) })) });
}

/** POST /admin/calendar */
export async function createAdminCalendarEvent(req, res) {
  assertAdmin(req);
  const { title, course, room, classGroup, eventType, priority, startAt, endAt, description, groupId } =
    req.body;
  if (!title || !eventType || !startAt || !endAt) {
    throw ApiError.badRequest("title, eventType, startAt, endAt required");
  }
  const targetWs = groupId || req.workspace._id;
  const event = await WorkspaceEvent.create({
    tenantId: req.user.tenantId,
    workspaceId: targetWs,
    createdBy: req.user._id,
    title,
    course,
    room,
    classGroup,
    eventType,
    priority: priority ?? "medium",
    startAt: new Date(startAt),
    endAt: new Date(endAt),
    description,
  });

  const { fanOutWorkspaceEventToStudents } = await import("../services/studentEducationService.js");
  await fanOutWorkspaceEventToStudents({
    tenantId: req.user.tenantId,
    workspaceId: targetWs,
    workspaceEvent: event,
  });

  await notifyWorkspaceRoleMembers({
    tenantId: req.user.tenantId,
    workspaceId: targetWs,
    roles: ["student", "teacher"],
    type: "timetable",
    title: `Schedule update: ${title}`,
    body: description?.slice(0, 120) ?? "",
    linkView: "calendar",
  });

  return res.status(201).json(event);
}

/** PATCH /admin/members — update role, courses, or assigned class/group workspaces */
export async function updateAdminMember(req, res) {
  assertDeptHead(req);
  const { userId, workspaceId, workspaceRole, teachingCourses } = req.body;
  if (!userId) throw ApiError.badRequest("userId is required");

  const targetWorkspaceIds = parseEducationGroupIds({
    groupIds: req.body.workspaceIds ?? req.body.groupIds ?? (workspaceId ? [workspaceId] : []),
  });
  if (targetWorkspaceIds === null) {
    throw ApiError.badRequest("Invalid class/group id in workspaceIds");
  }
  if (!targetWorkspaceIds.length) {
    throw ApiError.badRequest("At least one class/group is required");
  }

  const user = await User.findOne({
    _id: userId,
    tenantId: req.user.tenantId,
  });
  if (!user) throw ApiError.notFound("User not found");

  const nextRole = workspaceRole ?? "teacher";
  if (!EDUCATION_MEMBER_ROLES.has(nextRole)) {
    throw ApiError.badRequest("workspaceRole must be student, teacher, or manager (department head)");
  }
  if (nextRole !== "teacher" && targetWorkspaceIds.length > 1) {
    throw ApiError.badRequest("Only teachers can be assigned to multiple classes at once");
  }

  const groups = await Workspace.find({
    _id: { $in: targetWorkspaceIds },
    tenantId: req.user.tenantId,
    type: { $in: ["group", "class"] },
  });
  if (groups.length !== targetWorkspaceIds.length) {
    throw ApiError.notFound("One or more classes / groups were not found");
  }
  const groupById = Object.fromEntries(groups.map((g) => [String(g._id), g]));

  const scopeIds = await resolveScopeWorkspaceIds(req);
  // Include every education membership in scope so we can replace legacy dept/grade
  // assignments and support first-time class assignment without a prior record.
  const currentAccesses = await UserWorkspaceAccess.find({
    tenantId: req.user.tenantId,
    userId,
    workspaceId: { $in: scopeIds },
    workspaceRole: { $in: [...EDUCATION_MEMBER_ROLES] },
  });

  const targetSet = new Set(targetWorkspaceIds.map(String));
  const tenant = await Tenant.findById(req.user.tenantId).select("sector");
  const sector = tenant?.sector ?? "education";
  const removedWorkspaceIds = [];

  for (const access of currentAccesses) {
    const currentId = String(access.workspaceId);
    if (!targetSet.has(currentId)) {
      await UserWorkspaceAccess.deleteOne({ _id: access._id });
      await Conversation.updateOne(
        { workspaceId: access.workspaceId, type: "workspace" },
        { $pull: { participants: user._id } }
      );
      removedWorkspaceIds.push(currentId);
    }
  }

  const accesses = [];
  for (const id of targetWorkspaceIds) {
    const access = await assignUserToEducationGroup({
      tenantId: req.user.tenantId,
      sector,
      group: groupById[String(id)],
      user,
      workspaceRole: nextRole,
      teachingCourses,
      invitedBy: req.user._id,
      notifyTitle: "Class assignment updated",
      notifyBody: `Your department assignment was updated for ${groupById[String(id)].name}.`,
    });
    accesses.push(access);
  }

  await notifyUserInWorkspace({
    tenantId: req.user.tenantId,
    workspaceId: targetWorkspaceIds[0],
    userId,
    type: "message",
    title: "Profile updated",
    body: "Your role, courses, or class/group assignments were updated by the department.",
    linkView: "overview",
  });

  return res.json({
    access: accesses[0]?.toJSON(),
    accesses: accesses.map((a) => a.toJSON()),
    assignedWorkspaceIds: targetWorkspaceIds,
    assignedGroups: targetWorkspaceIds.map((id) => groupById[String(id)].name),
    removedWorkspaceIds,
  });
}

/** DELETE /admin/members — remove user from a group/workspace */
export async function removeAdminMember(req, res) {
  assertDeptHead(req);
  const userId = req.query.userId || req.body?.userId;
  const workspaceId = req.query.workspaceId || req.body?.workspaceId;
  if (!userId || !workspaceId) throw ApiError.badRequest("userId and workspaceId are required");

  const result = await UserWorkspaceAccess.deleteOne({
    tenantId: req.user.tenantId,
    userId,
    workspaceId,
  });
  if (!result.deletedCount) throw ApiError.notFound("Membership not found");

  await notifyUserInWorkspace({
    tenantId: req.user.tenantId,
    workspaceId,
    userId,
    type: "message",
    title: "Removed from class",
    body: "Your access to this class was removed by the department.",
    linkView: "overview",
  });

  return res.json({ ok: true });
}

/** DELETE /admin/parents/:relationId */
export async function deleteParentLink(req, res) {
  assertDeptHead(req);
  const result = await ParentStudentRelation.deleteOne({
    _id: req.params.relationId,
    tenantId: req.user.tenantId,
  });
  if (!result.deletedCount) throw ApiError.notFound("Parent link not found");
  return res.json({ ok: true });
}

/** GET /admin/attendance/grades — grade → class list */
export async function getAttendanceGrades(req, res) {
  assertAdmin(req);
  const tree = await getAttendanceGradeTree(req.user.tenantId, req.workspace._id);
  return res.json(tree);
}

/** GET /admin/attendance/weekly?groupId=&weekStart= */
export async function getAttendanceWeekly(req, res) {
  assertAdmin(req);
  const groupId = req.query.groupId;
  if (!groupId) throw ApiError.badRequest("groupId is required");
  const weekly = await getGroupWeeklyAttendance(
    req.user.tenantId,
    groupId,
    req.query.weekStart
  );
  const group = await Workspace.findById(groupId).select("name type").lean();
  return res.json({ group, weekly });
}

/** GET /admin/exams/grouped — exams per group/class */
export async function getExamsGrouped(req, res) {
  assertAdmin(req);
  const hierarchy = await buildHierarchy(req.user.tenantId, req.workspace._id);
  const groups = [
    ...hierarchy.unassignedGroups,
    ...hierarchy.grades.flatMap((g) => g.groups),
  ];
  const result = [];
  for (const g of groups) {
    const exams = await ClassExam.find({
      tenantId: req.user.tenantId,
      workspaceId: g.id,
    })
      .sort({ scheduledAt: 1 })
      .lean();
    result.push({
      groupId: g.id,
      groupName: g.name,
      exams: exams.map((e) => ({
        ...e,
        id: String(e._id),
        workspaceId: String(e.workspaceId),
        teacherUserId: e.teacherUserId ? String(e.teacherUserId) : undefined,
      })),
    });
  }
  return res.json({ groups: result });
}

/** POST /admin/exams — department head schedules exam for a group */
export async function createAdminExam(req, res) {
  assertDeptHead(req);
  const {
    groupId,
    title,
    subject,
    examType,
    scheduledAt,
    durationMinutes,
    room,
    maxGrade,
    coefficient,
    teacherUserId,
  } = req.body;
  if (!title || !subject || !scheduledAt) {
    throw ApiError.badRequest("title, subject, scheduledAt required");
  }
  let parsedCoefficient;
  try {
    parsedCoefficient = parseExamCoefficient(coefficient);
  } catch (err) {
    throw ApiError.badRequest(err.message);
  }
  const wsId = groupId || req.workspace._id;

  let resolvedTeacherUserId = null;
  let resolvedTeacherName = "";
  if (teacherUserId) {
    if (!mongoose.isValidObjectId(teacherUserId)) {
      throw ApiError.badRequest("Invalid teacherUserId");
    }
    const access = await UserWorkspaceAccess.findOne({
      tenantId: req.user.tenantId,
      workspaceId: wsId,
      userId: teacherUserId,
      workspaceRole: "teacher",
    })
      .select("userId")
      .lean();
    if (!access) {
      throw ApiError.badRequest("Selected teacher is not assigned to this class/group");
    }
    const t = await User.findById(teacherUserId).select("name").lean();
    resolvedTeacherUserId = teacherUserId;
    resolvedTeacherName = t?.name ?? "";
  } else {
    // Default to the scheduling actor (dept head) as the responsible party.
    resolvedTeacherUserId = req.user._id;
    resolvedTeacherName = req.user.name ?? "";
  }

  const exam = await ClassExam.create({
    tenantId: req.user.tenantId,
    workspaceId: wsId,
    createdBy: req.user._id,
    teacherUserId: resolvedTeacherUserId,
    teacherName: resolvedTeacherName,
    title,
    subject,
    examType: examType ?? "midterm",
    scheduledAt: new Date(scheduledAt),
    durationMinutes: durationMinutes ?? 120,
    room,
    maxGrade: maxGrade ?? 20,
    coefficient: parsedCoefficient,
    status: "upcoming",
  });

  const { fanOutClassExamToStudents } = await import("../services/studentEducationService.js");
  await fanOutClassExamToStudents({
    tenantId: req.user.tenantId,
    workspaceId: wsId,
    classExam: exam,
    teacherName: resolvedTeacherName || req.user.name || "Administration",
  });

  await notifyWorkspaceRoleMembers({
    tenantId: req.user.tenantId,
    workspaceId: wsId,
    roles: ["student", "teacher"],
    type: "exam",
    title: `New exam: ${title}`,
    body: `${subject} · ${new Date(scheduledAt).toLocaleString()}`,
    linkView: "exams",
  });

  return res.status(201).json({ exam });
}

/** PATCH /admin/exams/:examId — department head updates exam details */
export async function patchAdminExam(req, res) {
  assertDeptHead(req);
  const body = req.body ?? {};
  const {
    title,
    subject,
    examType,
    scheduledAt,
    durationMinutes,
    room,
    maxGrade,
    coefficient,
    teacherUserId,
    groupId,
  } = body;

  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const scopeSet = new Set(workspaceIds.map(String));
  const exam = await ClassExam.findOne({
    _id: req.params.examId,
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds },
  });
  if (!exam) throw ApiError.notFound("Exam not found");

  const oldWorkspaceId = String(exam.workspaceId);
  let touched = false;

  if (title !== undefined) {
    const next = String(title).trim();
    if (!next) throw ApiError.badRequest("title cannot be empty");
    exam.title = next;
    touched = true;
  }
  if (subject !== undefined) {
    const next = String(subject).trim();
    if (!next) throw ApiError.badRequest("subject cannot be empty");
    exam.subject = next;
    touched = true;
  }
  if (examType !== undefined) {
    const allowed = new Set(["midterm", "final", "quiz", "oral", "practical"]);
    if (!allowed.has(examType)) throw ApiError.badRequest("Invalid examType");
    exam.examType = examType;
    touched = true;
  }
  if (scheduledAt !== undefined) {
    const when = new Date(scheduledAt);
    if (Number.isNaN(when.getTime())) throw ApiError.badRequest("Invalid scheduledAt");
    exam.scheduledAt = when;
    touched = true;
  }
  if (durationMinutes !== undefined) {
    const mins = Number(durationMinutes);
    if (!Number.isFinite(mins) || mins < 1) {
      throw ApiError.badRequest("durationMinutes must be a positive number");
    }
    exam.durationMinutes = mins;
    touched = true;
  }
  if (room !== undefined) {
    exam.room = String(room).trim().slice(0, 80);
    touched = true;
  }
  if (maxGrade !== undefined) {
    const max = Number(maxGrade);
    if (!Number.isFinite(max) || max < 1) {
      throw ApiError.badRequest("maxGrade must be at least 1");
    }
    exam.maxGrade = max;
    touched = true;
  }
  if (coefficient !== undefined) {
    try {
      exam.coefficient = parseExamCoefficient(coefficient);
    } catch (err) {
      throw ApiError.badRequest(err.message);
    }
    touched = true;
  }
  if (teacherUserId !== undefined) {
    if (!teacherUserId) {
      exam.teacherUserId = req.user._id;
      exam.teacherName = req.user.name ?? "";
    } else {
      if (!mongoose.isValidObjectId(teacherUserId)) {
        throw ApiError.badRequest("Invalid teacherUserId");
      }
      const wsForTeacher = groupId ? String(groupId) : String(exam.workspaceId);
      const access = await UserWorkspaceAccess.findOne({
        tenantId: req.user.tenantId,
        workspaceId: wsForTeacher,
        userId: teacherUserId,
        workspaceRole: "teacher",
      })
        .select("userId")
        .lean();
      if (!access) {
        throw ApiError.badRequest("Selected teacher is not assigned to this class/group");
      }
      const t = await User.findById(teacherUserId).select("name").lean();
      exam.teacherUserId = teacherUserId;
      exam.teacherName = t?.name ?? "";
    }
    touched = true;
  }
  if (groupId !== undefined) {
    const nextGroupId = String(groupId);
    if (!mongoose.isValidObjectId(nextGroupId)) {
      throw ApiError.badRequest("Invalid groupId");
    }
    if (!scopeSet.has(nextGroupId)) {
      throw ApiError.badRequest("Selected class/group is outside this department");
    }
    const group = await Workspace.findOne({
      _id: nextGroupId,
      tenantId: req.user.tenantId,
      type: { $in: ["group", "class"] },
    });
    if (!group) throw ApiError.notFound("Class/group not found");
    exam.workspaceId = group._id;
    touched = true;
  }

  if (!touched) throw ApiError.badRequest("No fields to update");

  await exam.save();

  const gradeSet = {};
  if (title !== undefined) gradeSet.title = exam.title;
  if (subject !== undefined) gradeSet.subject = exam.subject;
  if (maxGrade !== undefined) gradeSet.maxGrade = exam.maxGrade;
  if (coefficient !== undefined) gradeSet.coefficient = exam.coefficient;
  if (groupId !== undefined) gradeSet.workspaceId = exam.workspaceId;
  if (Object.keys(gradeSet).length) {
    await EducationGrade.updateMany(
      { tenantId: exam.tenantId, classExamId: exam._id },
      { $set: gradeSet },
    );
  }

  const { fanOutClassExamToStudents, removeFanOutClassExam } = await import(
    "../services/studentEducationService.js"
  );
  if (String(exam.workspaceId) !== oldWorkspaceId) {
    await removeFanOutClassExam(req.user.tenantId, oldWorkspaceId, exam._id);
  }
  await fanOutClassExamToStudents({
    tenantId: exam.tenantId,
    workspaceId: exam.workspaceId,
    classExam: exam,
    teacherName: exam.teacherName,
  });

  await notifyWorkspaceRoleMembers({
    tenantId: req.user.tenantId,
    workspaceId: exam.workspaceId,
    roles: ["student", "teacher"],
    type: "exam",
    title: `Exam updated: ${exam.title}`,
    body: `${exam.subject} · ${exam.scheduledAt.toLocaleString()}`,
    linkView: "exams",
  });

  return res.json({ exam: { ...exam.toObject(), id: String(exam._id) } });
}

/** DELETE /admin/exams/:examId */
export async function deleteAdminExam(req, res) {
  assertDeptHead(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const exam = await ClassExam.findOne({
    _id: req.params.examId,
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds },
  }).lean();

  const result = await ClassExam.deleteOne({
    _id: req.params.examId,
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds },
  });
  if (!result.deletedCount) throw ApiError.notFound("Exam not found");

  if (exam) {
    await notifyWorkspaceRoleMembers({
      tenantId: req.user.tenantId,
      workspaceId: exam.workspaceId,
      roles: ["student", "teacher"],
      type: "exam",
      title: `Exam cancelled: ${exam.title}`,
      body: "The department removed this exam from the schedule.",
      linkView: "exams",
    });
  }

  await EducationGrade.deleteMany({ classExamId: req.params.examId });
  const { removeFanOutClassExam } = await import("../services/studentEducationService.js");
  if (exam) {
    await removeFanOutClassExam(req.user.tenantId, exam.workspaceId, req.params.examId);
  }
  return res.json({ ok: true });
}

/** GET /admin/requests */
export async function listAdminRequests(req, res) {
  assertAdmin(req);
  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const filter = {
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
  };
  if (req.query.status) filter.status = req.query.status;

  const rows = await EducationRequest.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  const userIds = [
    ...new Set([
      ...rows.map((r) => String(r.requesterUserId)),
      ...rows.map((r) => r.reviewerUserId).filter(Boolean).map(String),
    ]),
  ];
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select("name email").lean()
    : [];
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));

  return res.json({
    requests: rows.map((r) => formatRequest(r, byId)),
    counts: {
      pending: rows.filter((r) => r.status === "pending").length,
      under_review: rows.filter((r) => r.status === "under_review").length,
    },
  });
}

/** PATCH /admin/requests/:id — approve | decline | under_review */
export async function reviewAdminRequest(req, res) {
  assertDeptHead(req);
  const { status, reviewerNote } = req.body;
  if (!["approved", "declined", "under_review", "pending"].includes(status)) {
    throw ApiError.badRequest("Invalid status");
  }

  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const doc = await EducationRequest.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds },
  });
  if (!doc) throw ApiError.notFound("Request not found");

  doc.status = status;
  doc.reviewerUserId = req.user._id;
  doc.reviewerNote = reviewerNote ?? "";
  doc.reviewedAt = new Date();
  await doc.save();

  if (status === "approved" || status === "declined" || status === "under_review") {
    await notifyRequestOutcome({
      tenantId: req.user.tenantId,
      workspaceId: doc.workspaceId,
      userId: doc.requesterUserId,
      request: doc,
      status,
      reviewerNote,
    });
  }

  const users = await User.find({ _id: { $in: [doc.requesterUserId, doc.reviewerUserId].filter(Boolean) } })
    .select("name email")
    .lean();
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));
  return res.json({ request: formatRequest(doc, byId) });
}

/** PATCH /admin/grades/:gradeId/validate — approve or reject teacher-submitted grades */
export async function validateAdminGrade(req, res) {
  assertDeptHead(req);
  const { action, validatorNote } = req.body;
  if (!["approve", "reject"].includes(action)) {
    throw ApiError.badRequest("action must be approve or reject");
  }

  const workspaceIds = await resolveScopeWorkspaceIds(req);
  const grade = await EducationGrade.findOne({
    _id: req.params.gradeId,
    tenantId: req.user.tenantId,
    workspaceId: { $in: workspaceIds },
  });
  if (!grade) throw ApiError.notFound("Grade not found");

  if (action === "approve") {
    if (grade.classExamId) {
      const exam = await ClassExam.findById(grade.classExamId).select("coefficient").lean();
      if (exam?.coefficient != null) {
        grade.coefficient = exam.coefficient;
      }
    }
    grade.validationStatus = "approved";
    grade.visibleToStudent = true;
    grade.publishedAt = new Date();
    grade.validatedAt = new Date();
    grade.validatorNote = validatorNote ?? "";
  } else {
    grade.validationStatus = "rejected";
    grade.visibleToStudent = false;
    grade.validatedAt = new Date();
    grade.validatorNote = validatorNote ?? "";
  }
  await grade.save();

  if (action === "approve") {
    await StudentNotification.create({
      tenantId: grade.tenantId,
      workspaceId: grade.workspaceId,
      studentId: grade.studentId,
      type: "grade",
      title: `Grade published: ${grade.title}`,
      body: `${grade.grade} / ${grade.maxGrade}`,
      linkView: "grades",
    });
  }

  await notifyWorkspaceRoleMembers({
    tenantId: req.user.tenantId,
    workspaceId: grade.workspaceId,
    roles: ["teacher"],
    type: "grade",
    title: `Grade ${action === "approve" ? "approved" : "rejected"}: ${grade.title}`,
    body: validatorNote?.slice(0, 200) ?? "",
    linkView: "exams",
  });

  return res.json({ grade: grade.toJSON() });
}
