import { ApiError } from "../utils/ApiError.js";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { StudentEvent } from "../models/StudentEvent.js";
import { EducationAssignment } from "../models/EducationAssignment.js";
import { EducationGrade } from "../models/EducationGrade.js";
import { EducationExam } from "../models/EducationExam.js";
import { AttendanceRecord } from "../models/AttendanceRecord.js";
import { EducationAnnouncement } from "../models/EducationAnnouncement.js";
import { WorkspaceEvent } from "../models/WorkspaceEvent.js";
import { ParentNotification } from "../models/ParentNotification.js";
import { computeGradeSummary } from "../utils/educationHelpers.js";
import {
  assertParent,
  assertChildLinked,
  getLinkedChildren,
  listTeachersForWorkspace,
  withId,
} from "../services/parentEducationService.js";
import { listAnnouncementsForViewer } from "../utils/announcementAudience.js";
import { resolveEducationHubWorkspaceIds } from "../services/educationSyncService.js";
import { getStudentTimetable } from "../services/studentEducationService.js";
import { ensureEducationDirectConversation } from "../services/educationMessaging.js";

function workspaceScope(req) {
  return {
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    parentUserId: req.user._id,
  };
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

async function resolveStudentId(req) {
  const scope = workspaceScope(req);
  const children = await getLinkedChildren(scope);
  if (!children.length) throw ApiError.notFound("No linked children in this workspace");

  const requested = req.query.studentId;
  const studentId = requested ?? children[0].id;
  await assertChildLinked({ ...scope, studentId });
  return { studentId, children };
}

/** GET /parent/hub?studentId= */
export async function getParentHub(req, res) {
  assertParent(req);
  const scope = workspaceScope(req);
  const { studentId, children } = await resolveStudentId(req);
  const now = new Date();
  const studentScope = { ...scope, studentId };

  const [
    assignments,
    exams,
    grades,
    records,
    studentEvents,
    workspaceEvents,
    announcements,
    notifications,
  ] = await Promise.all([
    EducationAssignment.find(studentScope).sort({ deadline: 1 }).lean(),
    EducationExam.find(studentScope).sort({ scheduledAt: 1 }).lean(),
    EducationGrade.find(studentScope).sort({ publishedAt: -1 }).lean(),
    AttendanceRecord.find(studentScope).sort({ date: -1 }).limit(120).lean(),
    StudentEvent.find(studentScope).sort({ startAt: 1 }).limit(80).lean(),
    WorkspaceEvent.find({ tenantId: scope.tenantId, workspaceId: scope.workspaceId })
      .sort({ startAt: 1 })
      .limit(40)
      .lean(),
    listAnnouncementsForViewer({
      tenantId: scope.tenantId,
      anchorWorkspaceId: scope.workspaceId,
      userId: scope.parentUserId,
      workspaceRole: "viewer",
      studentId,
      limit: 20,
    }),
    (async () => {
      const wsIds = await resolveEducationHubWorkspaceIds(scope.tenantId, scope.workspaceId);
      return ParentNotification.find({
        tenantId: scope.tenantId,
        parentUserId: scope.parentUserId,
        studentId,
        workspaceId: { $in: wsIds },
      })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
    })(),
  ]);

  const visibleAnnouncements = announcements;

  const child = children.find((c) => c.id === String(studentId));
  const summary = computeGradeSummary(grades);
  const present = records.filter((r) => r.status === "present" || r.status === "excused").length;
  const attendanceRate = records.length ? Math.round((present / records.length) * 1000) / 10 : null;
  const absences = records.filter((r) => r.status === "absent").length;
  const unreadNotifications = notifications.filter((n) => !n.readAt).length;

  const events = [
    ...studentEvents.map((e) => ({ ...e, scope: "student" })),
    ...workspaceEvents.map((e) => ({ ...e, scope: "class" })),
  ].sort((a, b) => new Date(a.startAt) - new Date(b.startAt));

  const teachers = await listTeachersForWorkspace(scope);

  return res.json({
    children,
    selectedStudentId: String(studentId),
    child: child ?? { id: String(studentId), name: "Student", email: "" },
    stats: {
      attendanceRate,
      absences,
      late: records.filter((r) => r.status === "late").length,
      pendingAssignments: assignments.filter((a) => a.status === "pending").length,
      upcomingExams: exams.filter((e) => e.status === "upcoming" && e.scheduledAt >= now).length,
      weightedAverage: summary.weightedAverage,
      gpa: summary.gpa,
      unreadNotifications,
      unreadMessages: 0,
    },
    assignments: withId(assignments),
    exams: withId(exams),
    grades: withId(grades),
    gradeSummary: summary,
    attendance: {
      records: withId(records),
      summary: {
        rate: attendanceRate ?? 0,
        absences,
        late: records.filter((r) => r.status === "late").length,
        excused: records.filter((r) => r.status === "excused").length,
      },
    },
    events: withId(events),
    announcements: withId(visibleAnnouncements),
    notifications: withId(notifications),
    teachers,
    upcomingExams: withId(exams.filter((e) => e.scheduledAt >= now).slice(0, 5)),
    recentGrades: withId(grades.slice(0, 5)),
    recentAssignments: withId(assignments.slice(0, 5)),
    recentAnnouncements: withId(visibleAnnouncements.slice(0, 4)),
  });
}

/** GET /parent/calendar */
export async function getParentCalendar(req, res) {
  assertParent(req);
  const scope = workspaceScope(req);
  const { studentId } = await resolveStudentId(req);

  let filter = { tenantId: scope.tenantId, workspaceId: scope.workspaceId };
  if (req.query.date) {
    const d = new Date(req.query.date);
    filter.startAt = { $gte: startOfDay(d), $lte: endOfDay(d) };
  }

  const [studentEvents, workspaceEvents] = await Promise.all([
    StudentEvent.find({ ...filter, studentId }).sort({ startAt: 1 }).lean(),
    WorkspaceEvent.find(filter).sort({ startAt: 1 }).lean(),
  ]);

  const events = withId([...studentEvents, ...workspaceEvents].sort(
    (a, b) => new Date(a.startAt) - new Date(b.startAt)
  ));
  return res.json({ events });
}

/** GET /parent/notifications */
export async function listParentNotifications(req, res) {
  assertParent(req);
  const scope = workspaceScope(req);
  const { studentId } = await resolveStudentId(req);
  const notifications = await ParentNotification.find({ ...scope, studentId })
    .sort({ createdAt: -1 })
    .lean();
  const unreadCount = notifications.filter((n) => !n.readAt).length;
  return res.json({ notifications: withId(notifications), unreadCount });
}

/** PATCH /parent/notifications/:id/read */
export async function markParentNotificationRead(req, res) {
  assertParent(req);
  const scope = workspaceScope(req);
  const notification = await ParentNotification.findOneAndUpdate(
    { _id: req.params.id, ...scope },
    { readAt: new Date() },
    { new: true }
  );
  if (!notification) throw ApiError.notFound("Notification not found");
  return res.json({ notification: withId(notification) });
}

/** POST /parent/notifications/read-all */
export async function markAllParentNotificationsRead(req, res) {
  assertParent(req);
  const scope = workspaceScope(req);
  const { studentId } = await resolveStudentId(req);
  await ParentNotification.updateMany(
    { ...scope, studentId, readAt: null },
    { readAt: new Date() }
  );
  return res.json({ ok: true });
}

/** GET /parent/teachers */
export async function listParentTeachers(req, res) {
  assertParent(req);
  const scope = workspaceScope(req);
  const teachers = await listTeachersForWorkspace(scope);
  return res.json({ teachers });
}

/** GET /parent/timetable?studentId= */
export async function getParentTimetable(req, res) {
  assertParent(req);
  const scope = workspaceScope(req);
  const { studentId } = await resolveStudentId(req);
  const timetable = await getStudentTimetable({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    studentId,
  });
  return res.json({ timetable });
}

/** POST /parent/messages/teacher-thread */
export async function ensureParentTeacherThread(req, res) {
  assertParent(req);
  const scope = workspaceScope(req);
  const { teacherUserId, studentId: bodyStudentId } = req.body;
  if (!teacherUserId) throw ApiError.badRequest("teacherUserId is required");

  const studentId = bodyStudentId ?? (await resolveStudentId(req)).studentId;
  await assertChildLinked({ ...scope, studentId });

  const access = await UserWorkspaceAccess.findOne({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    userId: teacherUserId,
    workspaceRole: { $in: ["teacher", "manager", "admin", "owner"] },
  });
  if (!access) throw ApiError.forbidden("This user is not an instructor in this workspace");

  const [teacher, student, parent] = await Promise.all([
    User.findById(teacherUserId).select("name").lean(),
    User.findById(studentId).select("name").lean(),
    User.findById(scope.parentUserId).select("name").lean(),
  ]);

  const conv = await ensureEducationDirectConversation({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    participantIds: [scope.parentUserId, teacherUserId],
    channelKind: "dm_teacher_parent",
    linkedStudentId: studentId,
    name: `${parent?.name ?? "Parent"} ↔ ${teacher?.name ?? "Teacher"} (${student?.name ?? "Student"})`,
    createdBy: scope.parentUserId,
  });

  return res.json({
    conversation: {
      id: String(conv._id),
      name: conv.name,
      channelKind: conv.channelKind,
    },
  });
}
