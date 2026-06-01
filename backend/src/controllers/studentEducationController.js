import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { StudentEvent } from "../models/StudentEvent.js";
import { EducationAssignment } from "../models/EducationAssignment.js";
import { AssignmentSubmission } from "../models/AssignmentSubmission.js";
import { EducationGrade } from "../models/EducationGrade.js";
import { EducationExam } from "../models/EducationExam.js";
import { AttendanceRecord } from "../models/AttendanceRecord.js";
import { EducationDocument } from "../models/EducationDocument.js";
import { StudentNotification } from "../models/StudentNotification.js";
import { computeGradeSummary } from "../utils/educationHelpers.js";
import { buildStudentHub, getStudentTimetable } from "../services/studentEducationService.js";
import { notifyWorkspaceTeachers } from "../services/educationSyncService.js";
import { buildStudentDocumentCenter } from "../services/educationDocumentService.js";
import { ParentStudentRelation } from "../models/ParentStudentRelation.js";
import { TeacherParentNote } from "../models/TeacherParentNote.js";
import { Conversation } from "../models/Conversation.js";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { ensureEducationDirectConversation } from "../services/educationMessaging.js";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function studentScope(req) {
  return {
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    studentId: req.user._id,
  };
}

function assertStudentOrSelf(req) {
  if (req.isWorkspaceImplicit) return;
  const role = req.workspaceAccess?.workspaceRole;
  if (role === "student" || role === "viewer") return;
  throw ApiError.forbidden("This endpoint is for students only");
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

/** GET /api/workspaces/:workspaceId/student/hub — full bundle for the student dashboard */
export async function getStudentHub(req, res) {
  assertStudentOrSelf(req);
  const hub = await buildStudentHub(studentScope(req));
  return res.json(hub);
}

/** GET /api/workspaces/:workspaceId/student/timetable */
export async function getStudentTimetableHandler(req, res) {
  assertStudentOrSelf(req);
  const timetable = await getStudentTimetable(studentScope(req));
  return res.json(timetable);
}

/** GET /api/workspaces/:workspaceId/student/dashboard */
export async function getStudentDashboard(req, res) {
  assertStudentOrSelf(req);
  const scope = studentScope(req);
  const now = new Date();

  const [assignments, exams, grades, notifications, events] = await Promise.all([
    EducationAssignment.find(scope).sort({ deadline: 1 }).limit(20).lean(),
    EducationExam.find({ ...scope, scheduledAt: { $gte: now }, status: "upcoming" })
      .sort({ scheduledAt: 1 })
      .limit(5)
      .lean(),
    EducationGrade.find(scope).lean(),
    StudentNotification.find({ ...scope, readAt: null }).sort({ createdAt: -1 }).limit(10).lean(),
    StudentEvent.find({ ...scope, startAt: { $gte: now } }).sort({ startAt: 1 }).limit(8).lean(),
  ]);

  const pendingAssignments = assignments.filter((a) => a.status === "pending" || a.status === "submitted").length;
  const summary = computeGradeSummary(grades);

  const present = await AttendanceRecord.countDocuments({ ...scope, status: "present" });
  const total = await AttendanceRecord.countDocuments(scope);
  const attendanceRate = total ? Math.round((present / total) * 100) : null;

  return res.json({
    stats: {
      pendingAssignments,
      upcomingExams: exams.length,
      weightedAverage: summary.weightedAverage,
      gpa: summary.gpa,
      attendanceRate,
      unreadNotifications: notifications.length,
    },
    upcomingExams: exams,
    upcomingEvents: events,
    recentAssignments: assignments.slice(0, 5),
    gradeSummary: summary,
  });
}

/** GET /api/workspaces/:workspaceId/student/calendar?date=ISO&from=&to= */
export async function getStudentCalendar(req, res) {
  assertStudentOrSelf(req);
  const scope = studentScope(req);

  let from;
  let to;
  if (req.query.date) {
    const day = new Date(req.query.date);
    if (Number.isNaN(day.getTime())) throw ApiError.badRequest("Invalid date");
    from = startOfDay(day);
    to = endOfDay(day);
  } else {
    from = req.query.from ? new Date(req.query.from) : startOfDay(new Date());
    to = req.query.to ? new Date(req.query.to) : new Date(from.getTime() + 42 * 86400000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw ApiError.badRequest("Invalid from/to");
    }
  }

  const events = await StudentEvent.find({
    ...scope,
    startAt: { $lte: to },
    endAt: { $gte: from },
  })
    .sort({ startAt: 1 })
    .lean();

  return res.json({ events, from: from.toISOString(), to: to.toISOString() });
}

/** GET /api/workspaces/:workspaceId/student/assignments */
export async function listStudentAssignments(req, res) {
  assertStudentOrSelf(req);
  const assignments = await EducationAssignment.find(studentScope(req))
    .sort({ deadline: 1 })
    .lean();
  return res.json({ assignments });
}

/** GET /api/workspaces/:workspaceId/student/assignments/:assignmentId */
export async function getStudentAssignment(req, res) {
  assertStudentOrSelf(req);
  const { assignmentId } = req.params;
  if (!mongoose.isValidObjectId(assignmentId)) throw ApiError.badRequest("Invalid assignmentId");

  const assignment = await EducationAssignment.findOne({
    _id: assignmentId,
    ...studentScope(req),
  }).lean();
  if (!assignment) throw ApiError.notFound("Assignment not found");

  const submission = await AssignmentSubmission.findOne({
    assignmentId,
    studentId: req.user._id,
  }).lean();

  return res.json({ assignment, submission });
}

/** POST /api/workspaces/:workspaceId/student/assignments/:assignmentId/submit */
export async function submitAssignment(req, res) {
  assertStudentOrSelf(req);
  const { assignmentId } = req.params;
  if (!mongoose.isValidObjectId(assignmentId)) throw ApiError.badRequest("Invalid assignmentId");

  const assignment = await EducationAssignment.findOne({
    _id: assignmentId,
    ...studentScope(req),
  });
  if (!assignment) throw ApiError.notFound("Assignment not found");
  if (!assignment.submissionRequired) {
    throw ApiError.badRequest("This assignment does not require a submission");
  }

  const { files = [], note } = req.body || {};
  if (!Array.isArray(files) || files.length === 0) {
    throw ApiError.badRequest("At least one file is required");
  }

  const normalized = [];
  for (const f of files) {
    if (!f?.name || !f?.dataUrl) throw ApiError.badRequest("Each file needs name and dataUrl");
    const approxBytes = Math.ceil((f.dataUrl.length * 3) / 4);
    if (approxBytes > MAX_FILE_BYTES) {
      throw ApiError.badRequest(`File ${f.name} exceeds 5MB limit`);
    }
    const allowed = /\.(pdf|png|jpe?g|docx?)$/i.test(f.name) ||
      /^image\//.test(f.mimeType || "") ||
      /^application\/pdf/.test(f.mimeType || "");
    if (!allowed) throw ApiError.badRequest(`File type not allowed: ${f.name}`);
    normalized.push({
      name: f.name,
      mimeType: f.mimeType || "application/octet-stream",
      size: approxBytes,
      dataUrl: f.dataUrl,
    });
  }

  const isLate = new Date() > assignment.deadline;
  const scope = studentScope(req);

  const submission = await AssignmentSubmission.findOneAndUpdate(
    { assignmentId: assignment._id, studentId: req.user._id },
    {
      ...scope,
      assignmentId: assignment._id,
      files: normalized,
      note: note?.trim() || "",
      submittedAt: new Date(),
      isLate,
    },
    { upsert: true, new: true }
  );

  assignment.status = isLate ? "late" : "submitted";
  await assignment.save();

  await StudentNotification.create({
    ...scope,
    type: "assignment",
    title: "Assignment submitted",
    body: `You submitted "${assignment.title}".`,
    linkView: "assignments",
    readAt: new Date(),
  });

  await notifyWorkspaceTeachers({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    type: "submission",
    title: `New submission: ${assignment.title}`,
    body: `${req.user.name ?? "A student"} submitted work for review.`,
    linkView: "assignments",
  });

  return res.status(201).json({ submission: submission.toJSON(), assignment: assignment.toJSON() });
}

/** GET /api/workspaces/:workspaceId/student/grades */
export async function getStudentGrades(req, res) {
  assertStudentOrSelf(req);
  const grades = await EducationGrade.find({
    ...studentScope(req),
    $or: [{ visibleToStudent: true }, { visibleToStudent: { $exists: false } }],
  })
    .sort({ publishedAt: -1 })
    .lean();
  return res.json({ grades, summary: computeGradeSummary(grades) });
}

/** GET /api/workspaces/:workspaceId/student/exams */
export async function listStudentExams(req, res) {
  assertStudentOrSelf(req);
  const exams = await EducationExam.find(studentScope(req))
    .sort({ scheduledAt: 1 })
    .lean();
  return res.json({ exams });
}

/** GET /api/workspaces/:workspaceId/student/attendance */
export async function getStudentAttendance(req, res) {
  assertStudentOrSelf(req);
  const scope = studentScope(req);
  const records = await AttendanceRecord.find(scope).sort({ date: -1 }).limit(120).lean();

  const total = records.length;
  const present = records.filter((r) => r.status === "present" || r.status === "excused").length;
  const absences = records.filter((r) => r.status === "absent").length;
  const late = records.filter((r) => r.status === "late").length;
  const excused = records.filter((r) => r.status === "excused").length;
  const rate = total ? Math.round((present / total) * 1000) / 10 : 0;

  const byCourse = {};
  for (const r of records) {
    if (!byCourse[r.course]) byCourse[r.course] = { course: r.course, present: 0, total: 0 };
    byCourse[r.course].total += 1;
    if (r.status === "present" || r.status === "excused") byCourse[r.course].present += 1;
  }

  return res.json({
    records,
    summary: { rate, total, present, absences, late, excused },
    byCourse: Object.values(byCourse).map((c) => ({
      ...c,
      rate: c.total ? Math.round((c.present / c.total) * 1000) / 10 : 0,
    })),
  });
}

/** GET /api/workspaces/:workspaceId/student/documents */
export async function listStudentDocuments(req, res) {
  assertStudentOrSelf(req);
  const center = await buildStudentDocumentCenter(studentScope(req), {
    course: req.query.course?.trim(),
    category: req.query.category?.trim(),
    sort: req.query.sort ?? "date_desc",
  });
  return res.json(center);
}

/** GET /api/workspaces/:workspaceId/student/notifications */
export async function listStudentNotifications(req, res) {
  assertStudentOrSelf(req);
  const notifications = await StudentNotification.find(studentScope(req))
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  const unreadCount = notifications.filter((n) => !n.readAt).length;
  return res.json({ notifications, unreadCount });
}

/** PATCH /api/workspaces/:workspaceId/student/notifications/:id/read */
export async function markNotificationRead(req, res) {
  assertStudentOrSelf(req);
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw ApiError.badRequest("Invalid id");

  const n = await StudentNotification.findOneAndUpdate(
    { _id: id, ...studentScope(req) },
    { readAt: new Date() },
    { new: true }
  );
  if (!n) throw ApiError.notFound("Notification not found");
  return res.json({ notification: n.toJSON() });
}

/** POST /api/workspaces/:workspaceId/student/notifications/read-all */
export async function markAllNotificationsRead(req, res) {
  assertStudentOrSelf(req);
  await StudentNotification.updateMany(
    { ...studentScope(req), readAt: null },
    { readAt: new Date() }
  );
  return res.status(204).end();
}

/** GET /student/family — parent links, teacher notes, private threads */
export async function getStudentFamilyHub(req, res) {
  assertStudentOrSelf(req);
  const scope = studentScope(req);

  const parentLinks = await ParentStudentRelation.find({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    studentUserId: scope.studentId,
  }).lean();

  const parentIds = parentLinks.map((l) => l.parentUserId);
  const parents = parentIds.length
    ? await User.find({ _id: { $in: parentIds } }).select("name email").lean()
    : [];

  const notes = await TeacherParentNote.find({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    studentId: scope.studentId,
    $or: [{ parentUserId: null }, { parentUserId: { $in: parentIds } }],
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  const teacherIds = [...new Set(notes.map((n) => String(n.teacherId)))];
  const teachers = teacherIds.length
    ? await User.find({ _id: { $in: teacherIds } }).select("name email").lean()
    : [];
  const teacherById = Object.fromEntries(teachers.map((t) => [String(t._id), t]));

  const teacherStudentThreads = await Conversation.find({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    linkedStudentId: scope.studentId,
    channelKind: "dm_teacher_student",
    participants: scope.studentId,
  })
    .sort({ lastMessageAt: -1 })
    .limit(20)
    .lean();

  const otherIds = teacherStudentThreads
    .map((c) => c.participants.find((p) => String(p) !== String(scope.studentId)))
    .filter(Boolean);
  const otherUsers = otherIds.length
    ? await User.find({ _id: { $in: otherIds } }).select("name").lean()
    : [];
  const nameById = Object.fromEntries(otherUsers.map((u) => [String(u._id), u.name]));

  const parentThreads = await Conversation.find({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    linkedStudentId: scope.studentId,
    channelKind: "dm_student_parent",
    participants: scope.studentId,
  })
    .sort({ lastMessageAt: -1 })
    .lean();

  return res.json({
    parents: parents.map((p) => ({
      id: String(p._id),
      name: p.name,
      email: p.email,
    })),
    teacherNotes: notes.map((n) => ({
      id: String(n._id),
      title: n.title,
      body: n.body,
      teacherName: teacherById[String(n.teacherId)]?.name ?? "Teacher",
      createdAt: n.createdAt,
    })),
    teacherThreads: teacherStudentThreads.map((c) => {
      const oid = c.participants.find((p) => String(p) !== String(scope.studentId));
      return {
        id: String(c._id),
        teacherName: oid ? nameById[String(oid)] ?? "Teacher" : "Teacher",
        lastMessagePreview: c.lastMessagePreview,
        lastMessageAt: c.lastMessageAt,
      };
    }),
    parentThreads: parentThreads.map((c) => ({
      id: String(c._id),
      name: c.name,
      lastMessagePreview: c.lastMessagePreview,
      lastMessageAt: c.lastMessageAt,
    })),
  });
}

/** POST /student/messages/teacher-thread */
export async function ensureStudentTeacherThread(req, res) {
  assertStudentOrSelf(req);
  const scope = studentScope(req);
  const { teacherUserId } = req.body;
  if (!teacherUserId) throw ApiError.badRequest("teacherUserId is required");

  const access = await UserWorkspaceAccess.findOne({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    userId: teacherUserId,
    workspaceRole: { $in: ["teacher", "manager", "admin", "owner"] },
  });
  if (!access) throw ApiError.forbidden("This user is not an instructor in this workspace");

  const [teacher, student] = await Promise.all([
    User.findById(teacherUserId).select("name").lean(),
    User.findById(scope.studentId).select("name").lean(),
  ]);

  const conv = await ensureEducationDirectConversation({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    participantIds: [scope.studentId, teacherUserId],
    channelKind: "dm_teacher_student",
    linkedStudentId: scope.studentId,
    name: `${teacher?.name ?? "Teacher"} ↔ ${student?.name ?? "Student"}`,
    createdBy: scope.studentId,
  });

  return res.json({
    conversation: {
      id: String(conv._id),
      name: conv.name,
      channelKind: conv.channelKind,
    },
  });
}

/** POST /student/messages/parent-thread */
export async function ensureStudentParentThread(req, res) {
  assertStudentOrSelf(req);
  const scope = studentScope(req);
  const { parentUserId } = req.body;
  if (!parentUserId) throw ApiError.badRequest("parentUserId is required");

  const link = await ParentStudentRelation.findOne({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    studentUserId: scope.studentId,
    parentUserId,
  });
  if (!link) throw ApiError.forbidden("Not linked to this parent");

  const parent = await User.findById(parentUserId).select("name");
  const conv = await ensureEducationDirectConversation({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    participantIds: [scope.studentId, parentUserId],
    channelKind: "dm_student_parent",
    linkedStudentId: scope.studentId,
    name: `${req.user.name} ↔ ${parent?.name}`,
    createdBy: scope.studentId,
  });

  return res.json({
    conversation: {
      id: String(conv._id),
      name: conv.name,
      channelKind: conv.channelKind,
    },
  });
}
