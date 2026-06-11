import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { User } from "../models/User.js";
import { Workspace } from "../models/Workspace.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { ClassAssignment } from "../models/ClassAssignment.js";
import { ClassExam } from "../models/ClassExam.js";
import { WorkspaceEvent } from "../models/WorkspaceEvent.js";
import { EducationAnnouncement } from "../models/EducationAnnouncement.js";
import { EducationAssignment } from "../models/EducationAssignment.js";
import { EducationGrade } from "../models/EducationGrade.js";
import { AttendanceRecord } from "../models/AttendanceRecord.js";
import { EducationDocument } from "../models/EducationDocument.js";
import { AssignmentSubmission } from "../models/AssignmentSubmission.js";
import { ParentStudentRelation } from "../models/ParentStudentRelation.js";
import { StudentNotification } from "../models/StudentNotification.js";
import { ParentNotification } from "../models/ParentNotification.js";
import {
  buildDocumentDestinations,
  buildTeacherHub,
  buildTeacherTimetable,
} from "../services/teacherEducationService.js";
import {
  notifyAnnouncementAudience,
  notifyDeptHeadsInTree,
} from "../services/educationSyncService.js";
import { TeacherParentNote } from "../models/TeacherParentNote.js";
import { ensureEducationDirectConversation } from "../services/educationMessaging.js";
import {
  fanOutClassExamToStudents,
  fanOutWorkspaceEventToStudents,
  removeFanOutClassExam,
} from "../services/studentEducationService.js";
import { inferFileType, normalizeCategory } from "../services/educationDocumentService.js";
import { parseAudienceTargets, assertAudienceTargetsInScope } from "../utils/announcementAudience.js";
import {
  listWorkspaceStudents,
  computeExamGradeTable,
  computeClassAnalytics,
  computeGradeSummary,
} from "../utils/educationHelpers.js";
import {
  getDescendantWorkspaceIds,
} from "../services/educationAdminService.js";
import {
  hasFullEducationScope,
  getTeachingCourses,
  assertCourseAllowed,
  assignmentFilter,
  examFilter,
  examFilterAsync,
  eventFilter,
  attendanceFilter,
  gradeFilter,
  gradeFilterAsync,
  studentAssignmentFilter,
  documentFilter,
  announcementFilter,
  ensureTeachingCoursesAssigned,
} from "../utils/teacherCourses.js";

const TEACHER_ROLES = new Set(["owner", "admin", "manager", "teacher"]);

function workspaceScope(req) {
  return {
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
  };
}

function assertTeacher(req) {
  if (req.isWorkspaceImplicit) return;
  const role = req.workspaceAccess?.workspaceRole;
  if (TEACHER_ROLES.has(role)) return;
  throw ApiError.forbidden("This endpoint is for teachers and staff only");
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

function withId(doc) {
  if (!doc) return doc;
  if (Array.isArray(doc)) return doc.map(withId);
  const id = doc._id != null ? String(doc._id) : doc.id;
  return { ...doc, id };
}

const RESOURCE_DESTINATIONS = new Set([
  "entire_department",
  "grade",
  "class",
  "group",
  "student",
  "parent",
  "multiple_classes",
  "multiple_groups",
]);

function objectIdList(values = []) {
  return [...new Set(values.map((v) => String(v ?? "").trim()).filter(Boolean))]
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));
}

async function assertWorkspacesInEducationTree(scope, ids) {
  if (!ids.length) return;
  const allowed = new Set(
    (await getDescendantWorkspaceIds(scope.workspaceId, scope.tenantId)).map(String)
  );
  allowed.add(String(scope.workspaceId));
  for (const id of ids) {
    if (!allowed.has(String(id))) {
      throw ApiError.badRequest("Invalid destination workspace");
    }
  }
}

async function listStudentsForWorkspaceIds(scope, workspaceIds) {
  const byStudent = new Map();
  for (const wsId of workspaceIds) {
    const rows = await listWorkspaceStudents(scope.tenantId, wsId);
    for (const row of rows) byStudent.set(String(row.userId), row);
  }
  return [...byStudent.values()];
}

async function resolveResourceTargets(scope, destinationType, destinationIds) {
  const type = RESOURCE_DESTINATIONS.has(destinationType) ? destinationType : "class";
  const ids = objectIdList(destinationIds);

  if (type === "student") {
    const all = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
    const allowed = new Map(all.map((s) => [String(s.userId), s]));
    const selected = ids.map((id) => allowed.get(String(id))).filter(Boolean);
    if (!selected.length) throw ApiError.badRequest("Select at least one valid student");
    return { type, ids, students: selected, parents: [] };
  }

  if (type === "parent") {
    const relQuery = { tenantId: scope.tenantId };
    const scopeIds = await getDescendantWorkspaceIds(scope.workspaceId, scope.tenantId);
    relQuery.workspaceId = {
      $in: scopeIds.map((id) => new mongoose.Types.ObjectId(id)),
    };
    if (ids.length) relQuery.parentUserId = { $in: ids };
    const rels = await ParentStudentRelation.find(relQuery).lean();
    if (!rels.length) throw ApiError.badRequest("No linked parents match this destination");
    const studentIds = [...new Set(rels.map((r) => String(r.studentUserId)))];
    const all = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
    const allowed = new Map(all.map((s) => [String(s.userId), s]));
    return {
      type,
      ids,
      students: studentIds.map((id) => allowed.get(id)).filter(Boolean),
      parents: rels,
    };
  }

  let workspaceIds = ids;
  if (type === "entire_department") {
    workspaceIds = [scope.workspaceId];
  } else {
    if (!workspaceIds.length) throw ApiError.badRequest("Select at least one destination");
    await assertWorkspacesInEducationTree(scope, workspaceIds);
  }

  const students = await listStudentsForWorkspaceIds(scope, workspaceIds);
  if (!students.length) {
    throw ApiError.badRequest("No students are enrolled in the selected destination");
  }
  return { type, ids: workspaceIds, students, parents: [] };
}

async function fanOutClassAssignment(scope, classAssignment, teacherName) {
  const students = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
  if (!students.length) return;
  const docs = students.map((s) => ({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    studentId: s.userId,
    classAssignmentId: classAssignment._id,
    title: classAssignment.title,
    course: classAssignment.course,
    teacherName,
    description: classAssignment.description,
    deadline: classAssignment.deadline,
    submissionRequired: classAssignment.submissionRequired,
    status: "pending",
    attachments: classAssignment.attachments ?? [],
  }));
  await EducationAssignment.insertMany(docs);
}

/** GET /teacher/hub */
export async function getTeacherHub(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const teachingCourses = await ensureTeachingCoursesAssigned(req);
  const studentIds = (
    await listWorkspaceStudents(scope.tenantId, scope.workspaceId)
  ).map((s) => s.userId);

  const [examMongoFilter, gradeMongoFilter] = await Promise.all([
    examFilterAsync(scope, req),
    gradeFilterAsync(scope, req, studentIds),
  ]);

  const hub = await buildTeacherHub(req, scope, {
    assignmentFilter: assignmentFilter(scope, req),
    examFilter: examMongoFilter,
    eventFilter: eventFilter(scope, req),
    gradeFilter: gradeMongoFilter,
    attendanceFilter: attendanceFilter(scope, req, studentIds),
    studentAssignmentFilter: studentAssignmentFilter(scope, req),
    documentFilter: documentFilter(scope, req, studentIds),
    teachingCourses,
    canManageAll: hasFullEducationScope(req),
  });

  let coursesForUi = [...(teachingCourses ?? [])];
  if (teachingCourses === null) {
    const fromHub = new Set();
    for (const a of hub.classAssignments ?? []) {
      const c = String(a.course ?? "").trim();
      if (c) fromHub.add(c);
    }
    for (const e of hub.classExams ?? []) {
      const s = String(e.subject ?? "").trim();
      if (s) fromHub.add(s);
    }
    coursesForUi = [...fromHub];
  }

  const canManageAll = hasFullEducationScope(req);
  const documentDestinations = await buildDocumentDestinations(scope, canManageAll);

  return res.json({
    ...hub,
    teachingCourses: coursesForUi,
    canManageAllCourses: canManageAll,
    documentDestinations,
  });
}

/** GET /teacher/timetable */
export async function getTeacherTimetableHandler(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const teachingCourses = await ensureTeachingCoursesAssigned(req);
  const timetable = await buildTeacherTimetable(scope, {
    teachingCourses,
    canManageAll: hasFullEducationScope(req),
    teacherName: req.user.name ?? "Teacher",
    teacherUserId: req.user._id,
  });
  return res.json(timetable);
}

/** GET /teacher/calendar */
export async function getTeacherCalendar(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { date, from, to } = req.query;

  let filter = { ...eventFilter(scope, req) };
  if (date) {
    const d = new Date(date);
    filter.startAt = { $gte: startOfDay(d), $lte: endOfDay(d) };
  } else if (from || to) {
    filter.startAt = {};
    if (from) filter.startAt.$gte = new Date(from);
    if (to) filter.startAt.$lte = new Date(to);
  }

  const events = await WorkspaceEvent.find(filter).sort({ startAt: 1 }).lean();
  return res.json({ events });
}

/** POST /teacher/calendar */
export async function createCalendarEvent(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { title, course, room, classGroup, eventType, priority, startAt, endAt, description } =
    req.body;
  if (!title || !eventType || !startAt || !endAt) {
    throw ApiError.badRequest("title, eventType, startAt, and endAt are required");
  }
  if (course) assertCourseAllowed(req, course);
  const event = await WorkspaceEvent.create({
    ...scope,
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

  await fanOutWorkspaceEventToStudents({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    workspaceEvent: event,
  });

  await notifyWorkspaceRoleMembers({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    roles: ["student"],
    type: "timetable",
    title: `Schedule update: ${title}`,
    body: `${course ?? "Class"} · ${new Date(startAt).toLocaleString()}`,
    linkView: "calendar",
  });

  return res.status(201).json(event);
}

/** PATCH /teacher/calendar/:eventId */
export async function updateCalendarEvent(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  if (req.body.course) assertCourseAllowed(req, req.body.course);
  const event = await WorkspaceEvent.findOneAndUpdate(
    { _id: req.params.eventId, ...eventFilter(scope, req) },
    { $set: req.body },
    { new: true }
  );
  if (!event) throw ApiError.notFound("Event not found");
  return res.json(event);
}

/** DELETE /teacher/calendar/:eventId */
export async function deleteCalendarEvent(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const result = await WorkspaceEvent.deleteOne({ _id: req.params.eventId, ...eventFilter(scope, req) });
  if (!result.deletedCount) throw ApiError.notFound("Event not found");
  return res.json({ ok: true });
}

/** GET /teacher/assignments */
export async function listTeacherAssignments(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const assignments = await ClassAssignment.find(assignmentFilter(scope, req)).sort({ deadline: -1 }).lean();
  return res.json({ assignments });
}

/** POST /teacher/assignments */
export async function createTeacherAssignment(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { title, course, description, deadline, submissionRequired, attachments } = req.body;
  if (!title || !course || !deadline) {
    throw ApiError.badRequest("title, course, and deadline are required");
  }
  assertCourseAllowed(req, course);
  const doc = await ClassAssignment.create({
    ...scope,
    createdBy: req.user._id,
    title,
    course,
    description,
    deadline: new Date(deadline),
    submissionRequired: submissionRequired !== false,
    attachments: attachments ?? [],
  });
  const teacherName = req.user.name ?? "Teacher";
  await fanOutClassAssignment(scope, doc, teacherName);

  await notifyWorkspaceRoleMembers({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    roles: ["student"],
    type: "assignment",
    title: `New assignment: ${title}`,
    body: `${course} · due ${new Date(deadline).toLocaleString()}`,
    linkView: "assignments",
  });

  return res.status(201).json(doc);
}

/** GET /teacher/assignments/:id/submissions */
export async function listAssignmentSubmissions(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const classId = req.params.id;
  const owned = await ClassAssignment.findOne({ _id: classId, ...assignmentFilter(scope, req) });
  if (!owned) throw ApiError.notFound("Assignment not found");
  const studentAssignments = await EducationAssignment.find({
    ...scope,
    classAssignmentId: classId,
  }).lean();
  const submissions = await AssignmentSubmission.find({
    ...scope,
    classAssignmentId: classId,
  }).lean();
  const students = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
  const byStudent = Object.fromEntries(students.map((s) => [String(s.userId), s]));

  const rows = studentAssignments.map((a) => {
    const sub = submissions.find((s) => String(s.assignmentId) === String(a._id));
    return {
      studentId: String(a.studentId),
      studentName: byStudent[String(a.studentId)]?.name ?? "Student",
      status: a.status,
      submittedAt: sub?.submittedAt ?? null,
      files: sub?.files ?? [],
      grade: a.grade,
      maxGrade: a.maxGrade,
      teacherComment: a.teacherComment,
      assignmentId: String(a._id),
      submissionId: sub?._id ? String(sub._id) : null,
      late: a.status === "late",
    };
  });
  return res.json({ rows });
}

/** PATCH /teacher/assignments/submissions/:assignmentId/grade */
export async function gradeSubmission(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { grade, maxGrade, teacherComment, status } = req.body;
  const assignment = await EducationAssignment.findOne({
    _id: req.params.assignmentId,
    ...studentAssignmentFilter(scope, req),
  });
  if (!assignment) throw ApiError.notFound("Assignment not found");
  if (grade != null) assignment.grade = String(grade);
  if (maxGrade != null) assignment.maxGrade = String(maxGrade);
  if (teacherComment != null) assignment.teacherComment = teacherComment;
  if (status) assignment.status = status;
  else if (grade != null) assignment.status = "graded";
  await assignment.save();

  await StudentNotification.create({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    studentId: assignment.studentId,
    type: "assignment",
    title: "Assignment graded",
    body: `Feedback on "${assignment.title}" is available.`,
    linkView: "assignments",
  });

  return res.json(assignment);
}

/** GET /teacher/exams */
export async function listTeacherExams(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const students = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
  const studentIds = students.map((s) => s.userId);
  const [examMongoFilter, gradeMongoFilter] = await Promise.all([
    examFilterAsync(scope, req),
    gradeFilterAsync(scope, req, studentIds),
  ]);
  const [exams, grades] = await Promise.all([
    ClassExam.find(examMongoFilter).sort({ scheduledAt: -1 }).lean(),
    EducationGrade.find(gradeMongoFilter).lean(),
  ]);
  return res.json({
    exams: exams.map((exam) => ({
      ...exam,
      id: exam._id,
      gradeTable: computeExamGradeTable(exam, students, grades),
    })),
  });
}

/** POST /teacher/exams */
export async function createTeacherExam(req, res) {
  assertTeacher(req);
  throw ApiError.forbidden(
    "Exams and coefficients are scheduled by the department head. Ask your department administration to schedule this exam.",
  );
}

/** PATCH /teacher/exams/:examId/grades */
export async function upsertExamGrades(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const examMongoFilter = await examFilterAsync(scope, req);
  const exam = await ClassExam.findOne({ _id: req.params.examId, ...examMongoFilter });
  if (!exam) throw ApiError.notFound("Exam not found");

  const entries = Array.isArray(req.body.entries) ? req.body.entries : [];
  const publishToStudents = req.body.publishToStudents !== false;
  const teacherName = req.user.name ?? "Teacher";
  const results = [];
  const classWorkspaceId = exam.workspaceId;

  for (const entry of entries) {
    if (!entry.studentId) continue;
    if (!mongoose.isValidObjectId(entry.studentId)) continue;
    const gradeVal = entry.grade != null ? Number(entry.grade) : null;
    if (gradeVal == null || Number.isNaN(gradeVal)) continue;

    const doc = await EducationGrade.findOneAndUpdate(
      {
        tenantId: scope.tenantId,
        workspaceId: classWorkspaceId,
        studentId: entry.studentId,
        classExamId: exam._id,
      },
      {
        $set: {
          subject: exam.subject,
          title: exam.title,
          kind: exam.examType === "quiz" ? "quiz" : "exam",
          grade: gradeVal,
          maxGrade: entry.maxGrade ?? exam.maxGrade,
          coefficient: exam.coefficient ?? 1,
          comment: entry.comment ?? "",
          teacherName,
          term: "semester2",
          publishedAt: null,
          visibleToStudent: false,
          validationStatus: publishToStudents ? "pending" : "draft",
          submittedForValidationAt: publishToStudents ? new Date() : null,
        },
      },
      { upsert: true, new: true }
    );
    results.push(doc);
  }

  if (entries.length && !results.length) {
    throw ApiError.badRequest(
      "No grades were saved. Check that each row has a valid numeric grade and student id."
    );
  }

  if (publishToStudents && results.length) {
    await notifyDeptHeadsInTree({
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      type: "grade",
      title: `Grades submitted for validation: ${exam.title}`,
      body: `${results.length} grade(s) awaiting administration approval.`,
      linkView: "grades",
    });
  }

  return res.json({ grades: results });
}

/** DELETE /teacher/exams/:examId */
export async function deleteTeacherExam(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const examMongoFilter = await examFilterAsync(scope, req);
  const exam = await ClassExam.findOne({ _id: req.params.examId, ...examMongoFilter }).lean();
  if (!exam) throw ApiError.notFound("Exam not found");

  await EducationGrade.deleteMany({
    tenantId: scope.tenantId,
    classExamId: exam._id,
  });
  await ClassExam.deleteOne({ _id: exam._id });
  await removeFanOutClassExam(scope.tenantId, exam.workspaceId, String(exam._id));
  return res.json({ ok: true });
}

/** GET /teacher/students */
export async function listTeacherStudents(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const students = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
  const studentIds = students.map((s) => s.userId);
  const gradeMongoFilter = await gradeFilterAsync(scope, req, studentIds);
  const [grades, records, assignments] = await Promise.all([
    EducationGrade.find(gradeMongoFilter).lean(),
    AttendanceRecord.find(attendanceFilter(scope, req, studentIds)).lean(),
    EducationAssignment.find({ ...studentAssignmentFilter(scope, req), studentId: { $in: studentIds } }).lean(),
  ]);

  return res.json({
    students: students.map((s, i) => {
      const sg = grades.filter((g) => String(g.studentId) === String(s.userId));
      const summary = computeGradeSummary(sg);
      const rec = records.filter((r) => String(r.studentId) === String(s.userId));
      const present = rec.filter((r) => r.status === "present" || r.status === "excused").length;
      return {
        id: String(s.userId),
        name: s.name,
        email: s.email,
        status: i % 3 === 0 ? "offline" : "online",
        weightedAverage: summary.weightedAverage,
        attendanceRate: rec.length ? Math.round((present / rec.length) * 1000) / 10 : null,
        pendingAssignments: assignments.filter(
          (a) => String(a.studentId) === String(s.userId) && a.status === "pending"
        ).length,
      };
    }),
  });
}

/** GET /teacher/attendance?date= */
export async function getTeacherAttendance(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const students = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
  const filter = attendanceFilter(scope, req, students.map((s) => s.userId));
  if (req.query.date) {
    const d = new Date(req.query.date);
    filter.date = { $gte: startOfDay(d), $lte: endOfDay(d) };
  }
  if (req.query.sessionId) filter.sessionId = String(req.query.sessionId);
  const records = await AttendanceRecord.find(filter).sort({ date: -1 }).lean();
  return res.json({ records, students });
}

/** POST /teacher/attendance */
export async function upsertAttendance(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { studentId, date, course, status, note, justified, sessionId } = req.body;
  if (!studentId || !date || !course || !status) {
    throw ApiError.badRequest("studentId, date, course, and status are required");
  }
  assertCourseAllowed(req, course);
  let finalStatus = status;
  if (status === "absent" && justified) finalStatus = "excused";

  const record = await AttendanceRecord.findOneAndUpdate(
    {
      ...scope,
      studentId,
      date: startOfDay(new Date(date)),
      course,
      ...(sessionId ? { sessionId: String(sessionId) } : {}),
    },
    {
      $set: {
        status: finalStatus,
        note: note ?? "",
        minutesLate: status === "late" ? Number(req.body.minutesLate ?? 0) : 0,
        sessionTitle: req.body.sessionTitle ?? course,
        subject: req.body.subject ?? course,
        teacherId: req.user._id,
        teacherName: req.user.name ?? "Teacher",
        classId: req.body.classId ?? req.body.groupId ?? scope.workspaceId,
        groupId: req.body.groupId ?? null,
        startTime: req.body.startTime ?? "",
        endTime: req.body.endTime ?? "",
      },
    },
    { upsert: true, new: true }
  );
  return res.json(record);
}

/** GET /teacher/announcements */
export async function listAnnouncements(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { listAnnouncementsForViewer } = await import("../utils/announcementAudience.js");
  const announcements = await listAnnouncementsForViewer({
    tenantId: scope.tenantId,
    anchorWorkspaceId: scope.workspaceId,
    userId: req.user._id,
    workspaceRole: req.workspaceAccess?.workspaceRole ?? "teacher",
    limit: 60,
  });
  return res.json({ announcements });
}

/** POST /teacher/announcements */
export async function createAnnouncement(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { title, content, attachments, pinned } = req.body;
  if (!title || !content) throw ApiError.badRequest("title and content are required");
  const targets = parseAudienceTargets({
    audienceTargets: req.body.audienceTargets,
    audience: req.body.audience ?? "students",
    targetGradeId: req.body.targetGradeId,
    targetGroupId: req.body.targetGroupId,
  });
  await assertAudienceTargetsInScope(scope.tenantId, scope.workspaceId, targets);
  const doc = await EducationAnnouncement.create({
    ...scope,
    createdBy: req.user._id,
    title,
    content,
    attachments: attachments ?? [],
    pinned: !!pinned,
    audience: targets[0]?.type === "all" ? "all" : "students",
    audienceTargets: targets,
    status: "published",
  });

  await notifyAnnouncementAudience({
    tenantId: scope.tenantId,
    schoolRootWorkspaceId: scope.workspaceId,
    targets,
    title: `Announcement: ${title}`,
    body: content.slice(0, 200),
    linkView: "announcements",
  });
  await notifyDeptHeadsInTree({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    type: "announcement",
    title: `Teacher announcement: ${title}`,
    body: content.slice(0, 200),
    linkView: "announcements",
  });

  return res.status(201).json(doc);
}

/** PATCH /teacher/announcements/:announcementId */
export async function updateAnnouncement(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const patch = {};
  for (const key of ["title", "content", "pinned"]) {
    if (key in req.body) patch[key] = req.body[key];
  }
  if (Array.isArray(req.body.audienceTargets) || req.body.audience) {
    const targets = parseAudienceTargets(req.body);
    await assertAudienceTargetsInScope(scope.tenantId, scope.workspaceId, targets);
    patch.audienceTargets = targets;
    patch.audience = targets[0]?.type === "all" ? "all" : "students";
  }
  const doc = await EducationAnnouncement.findOneAndUpdate(
    { _id: req.params.announcementId, ...scope, createdBy: req.user._id },
    { $set: patch },
    { new: true }
  );
  if (!doc) throw ApiError.notFound("Announcement not found");
  return res.json(doc);
}

/** PATCH /teacher/announcements/:announcementId/archive */
export async function archiveAnnouncement(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const doc = await EducationAnnouncement.findOneAndUpdate(
    { _id: req.params.announcementId, ...scope, createdBy: req.user._id },
    { $set: { status: "archived", archivedAt: new Date() } },
    { new: true }
  );
  if (!doc) throw ApiError.notFound("Announcement not found");
  return res.json(doc);
}

/** DELETE /teacher/announcements/:announcementId */
export async function deleteAnnouncement(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const result = await EducationAnnouncement.deleteOne({
    _id: req.params.announcementId,
    ...scope,
    createdBy: req.user._id,
  });
  if (!result.deletedCount) throw ApiError.notFound("Announcement not found");
  return res.json({ ok: true });
}

/** GET /teacher/documents */
export async function listTeacherDocuments(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const students = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
  const documents = await EducationDocument.find(
    documentFilter(scope, req, students.map((s) => s.userId))
  )
    .sort({ createdAt: -1 })
    .lean();
  return res.json({ documents: withId(documents) });
}

/** POST /teacher/documents — upload class resource (fan-out to students) */
export async function uploadTeacherDocument(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const {
    title,
    description,
    course,
    mimeType,
    fileName,
    dataUrl,
    category,
    size,
    destinationType,
    destinationIds,
  } = req.body;
  if (!title) throw ApiError.badRequest("title is required");
  const docCourse = course ?? "General";
  assertCourseAllowed(req, docCourse);

  const targets = await resolveResourceTargets(scope, destinationType, destinationIds ?? []);
  const students = targets.students;
  const classDocumentId = new mongoose.Types.ObjectId();
  const teacherName = req.user.name ?? "Teacher";
  const resolvedFileName = fileName || title;
  const resolvedMime = mimeType ?? "application/octet-stream";
  const approxSize =
    size ??
    (dataUrl ? Math.ceil((String(dataUrl).length * 3) / 4) : null);

  const maxBytesPerDoc = 12 * 1024 * 1024;
  if (approxSize != null && approxSize > maxBytesPerDoc) {
    throw ApiError.badRequest(
      "File is too large to publish (max ~12 MB). Use a smaller image or PDF."
    );
  }

  const docs = students.map((s) => ({
    ...scope,
    workspaceId: s.workspaceId ?? scope.workspaceId,
    studentId: s.userId,
    classDocumentId,
    title,
    fileName: resolvedFileName,
    fileType: inferFileType(resolvedMime, resolvedFileName),
    description: description ?? "",
    course: docCourse,
    category: normalizeCategory(category),
    kind: "resource",
    mimeType: resolvedMime,
    dataUrl: dataUrl ?? null,
    url: dataUrl ?? null,
    size: approxSize,
    uploadedBy: teacherName,
    uploadedByUserId: req.user._id,
    uploadedByRole: "teacher",
    destinationType: targets.type,
    destinationIds: targets.ids,
  }));

  if (docs.length && targets.type !== "parent") {
    await EducationDocument.insertMany(docs);
  }

  try {
    if (false) await Promise.resolve({
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      roles: ["student"],
      type: "document",
      title: `New document: ${title}`,
      body: `${docCourse} · ${normalizeCategory(category)}`,
      linkView: "documents",
    });
    if (targets.type === "parent") {
      const parentRows = targets.parents.map((rel) => ({
        tenantId: scope.tenantId,
        workspaceId: rel.workspaceId,
        parentUserId: rel.parentUserId,
        studentId: rel.studentUserId,
        type: "document",
        title: `New resource for parents: ${title}`,
        body: `${docCourse} - ${normalizeCategory(category)}`,
        linkView: "notifications",
      }));
      if (parentRows.length) await ParentNotification.insertMany(parentRows);
    } else {
      await StudentNotification.insertMany(
        students.map((s) => ({
          tenantId: scope.tenantId,
          workspaceId: s.workspaceId ?? scope.workspaceId,
          studentId: s.userId,
          type: "document",
          title: `New document: ${title}`,
          body: `${docCourse} - ${normalizeCategory(category)}`,
          linkView: "documents",
        }))
      );
    }
    await notifyDeptHeadsInTree({
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      type: "document",
      title: `Resource uploaded: ${title}`,
      body: `${teacherName} shared a resource with ${targets.type}.`,
      linkView: "documents",
    });
  } catch (notifyErr) {
    console.warn("[teacher] document notify failed:", notifyErr);
  }

  return res.status(201).json({
    classDocumentId: String(classDocumentId),
    count: targets.type === "parent" ? targets.parents.length : docs.length,
    destinationType: targets.type,
  });
}

/** GET /teacher/attendance/roster?date=&course= */
export async function getAttendanceRoster(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const date = req.query.date ? startOfDay(new Date(req.query.date)) : startOfDay(new Date());
  const courses = await ensureTeachingCoursesAssigned(req);
  if (courses !== null && !courses.length) {
    throw ApiError.badRequest(
      "No teaching courses assigned yet. Ask the department head to set your courses under Teachers."
    );
  }
  let defaultCourse = courses?.[0] ?? "";
  if (!defaultCourse && courses === null) {
    const sample = await ClassAssignment.findOne(assignmentFilter(scope, req))
      .select("course")
      .lean();
    defaultCourse = sample?.course ?? "";
  }
  const course = req.query.course || defaultCourse;
  if (!course) {
    throw ApiError.badRequest("Select a course for the attendance roster.");
  }
  assertCourseAllowed(req, course);

  const rosterWorkspaceId = req.query.groupId || req.query.classId || scope.workspaceId;
  const students = await listWorkspaceStudents(scope.tenantId, rosterWorkspaceId);
  const enrollmentIds = [...new Set(students.map((s) => s.workspaceId))];
  const recordFilter = {
    tenantId: scope.tenantId,
    workspaceId: { $in: enrollmentIds.length ? enrollmentIds : [scope.workspaceId] },
    date: { $gte: date, $lte: endOfDay(date) },
    course,
  };
  if (req.query.sessionId) recordFilter.sessionId = String(req.query.sessionId);
  const records = await AttendanceRecord.find(recordFilter).lean();

  const byStudent = Object.fromEntries(records.map((r) => [String(r.studentId), r]));

  return res.json({
    date: date.toISOString(),
    course,
    sessionId: req.query.sessionId ?? null,
    roster: students.map((s) => {
      const rec = byStudent[String(s.userId)];
      return {
        studentId: String(s.userId),
        studentName: s.name,
        status: rec?.status ?? null,
        note: rec?.note ?? "",
        justified: rec?.status === "excused",
        recordId: rec?._id ? String(rec._id) : null,
      };
    }),
  });
}

/** POST /teacher/attendance/bulk */
export async function bulkAttendance(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { date, course, entries, session } = req.body;
  if (!date || !course || !Array.isArray(entries) || !session?.id) {
    throw ApiError.badRequest("session, date, course, and entries are required");
  }
  assertCourseAllowed(req, course);
  const day = startOfDay(new Date(date));
  const results = [];
  const rosterWorkspaceId = session.groupId || session.classId || scope.workspaceId;
  const rosterStudents = await listWorkspaceStudents(scope.tenantId, rosterWorkspaceId);
  const classByStudent = Object.fromEntries(
    rosterStudents.map((s) => [String(s.userId), s.workspaceId])
  );

  for (const entry of entries) {
    if (!entry.studentId || !entry.status) continue;
    const rawStatus = entry.status;
    let status = rawStatus;
    if (rawStatus === "absent" && entry.justified) status = "excused";

    const studentWorkspaceId = classByStudent[String(entry.studentId)] ?? scope.workspaceId;

    const rec = await AttendanceRecord.findOneAndUpdate(
      {
        tenantId: scope.tenantId,
        workspaceId: studentWorkspaceId,
        studentId: entry.studentId,
        date: day,
        course,
        sessionId: String(session.id),
      },
      {
        $set: {
          status,
          note: entry.note ?? "",
          minutesLate: rawStatus === "late" ? Number(entry.minutesLate ?? 0) : 0,
          sessionTitle: session.title ?? course,
          subject: session.subject ?? course,
          teacherId: req.user._id,
          teacherName: req.user.name ?? "Teacher",
          classId: session.classId ?? session.groupId ?? studentWorkspaceId,
          groupId: session.groupId ?? null,
          startTime: session.startTime ?? "",
          endTime: session.endTime ?? "",
        },
      },
      { upsert: true, new: true }
    );
    results.push(rec);

    await StudentNotification.create({
      tenantId: scope.tenantId,
      workspaceId: studentWorkspaceId,
      studentId: entry.studentId,
      type: "attendance",
      title: `Attendance: ${course}`,
      body: `Marked as ${status} for ${day.toLocaleDateString()}.`,
      linkView: "attendance",
    });
  }

  await notifyDeptHeadsInTree({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    type: "attendance",
    title: `Attendance saved: ${session.title ?? course}`,
    body: `${results.length} attendance record(s) saved by ${req.user.name ?? "Teacher"}.`,
    linkView: "attendance",
  });

  return res.json({ saved: results.length, records: withId(results) });
}

/** GET /teacher/parent-links */
export async function listParentLinks(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const links = await ParentStudentRelation.find(scope).lean();
  const parentIds = [...new Set(links.map((l) => l.parentUserId))];
  const studentIds = [...new Set(links.map((l) => l.studentUserId))];
  const users = await User.find({ _id: { $in: [...parentIds, ...studentIds] } })
    .select("name email")
    .lean();
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));

  return res.json({
    links: links.map((l) => ({
      id: String(l._id),
      studentId: String(l.studentUserId),
      studentName: byId[String(l.studentUserId)]?.name ?? "Student",
      parentUserId: String(l.parentUserId),
      parentName: byId[String(l.parentUserId)]?.name ?? "Parent",
      parentEmail: byId[String(l.parentUserId)]?.email ?? "",
      relationship: l.relationship,
    })),
  });
}

/** GET /teacher/students/:studentId/parents */
export async function listStudentParents(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { studentId } = req.params;
  const links = await ParentStudentRelation.find({ ...scope, studentUserId: studentId }).lean();
  const parents = await User.find({ _id: { $in: links.map((l) => l.parentUserId) } })
    .select("name email")
    .lean();

  return res.json({
    parents: parents.map((p) => ({
      id: String(p._id),
      name: p.name,
      email: p.email,
    })),
  });
}

/** POST /teacher/messages/parent-thread */
export async function ensureParentMessageThread(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { studentId, parentUserId } = req.body;
  if (!studentId || !parentUserId) {
    throw ApiError.badRequest("studentId and parentUserId are required");
  }

  const link = await ParentStudentRelation.findOne({
    ...scope,
    studentUserId: studentId,
    parentUserId,
  });
  if (!link) throw ApiError.forbidden("Parent is not linked to this student");

  const [student, parent] = await Promise.all([
    User.findById(studentId).select("name"),
    User.findById(parentUserId).select("name"),
  ]);

  const conv = await ensureEducationDirectConversation({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    participantIds: [req.user._id, parentUserId],
    channelKind: "dm_teacher_parent",
    linkedStudentId: studentId,
    name: `${req.user.name} ↔ ${parent?.name} (${student?.name})`,
    createdBy: req.user._id,
  });

  return res.json({
    conversation: {
      id: String(conv._id),
      name: conv.name,
      channelKind: conv.channelKind,
      linkedStudentId: studentId,
    },
  });
}

/** POST /teacher/messages/student-thread — private DM with a student */
export async function ensureTeacherStudentThread(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { studentId } = req.body;
  if (!studentId) throw ApiError.badRequest("studentId is required");

  const students = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
  if (!students.some((s) => String(s.userId) === String(studentId))) {
    throw ApiError.forbidden("Student is not in this workspace");
  }

  const student = await User.findById(studentId).select("name").lean();
  const conv = await ensureEducationDirectConversation({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    participantIds: [req.user._id, studentId],
    channelKind: "dm_teacher_student",
    linkedStudentId: studentId,
    name: `${req.user.name ?? "Teacher"} ↔ ${student?.name ?? "Student"}`,
    createdBy: req.user._id,
  });

  return res.json({
    conversation: {
      id: String(conv._id),
      name: conv.name,
      channelKind: conv.channelKind,
      linkedStudentId: String(studentId),
    },
  });
}

/** POST /teacher/messages/parent-note */
export async function createParentNote(req, res) {
  assertTeacher(req);
  const scope = workspaceScope(req);
  const { studentId, parentUserId, title, body } = req.body;
  if (!studentId || !title || !body) {
    throw ApiError.badRequest("studentId, title, and body are required");
  }

  const note = await TeacherParentNote.create({
    ...scope,
    teacherId: req.user._id,
    studentId,
    parentUserId: parentUserId ?? null,
    title,
    body,
  });

  return res.status(201).json(withId(note.toJSON()));
}
