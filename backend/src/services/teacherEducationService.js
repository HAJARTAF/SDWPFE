/**
 * Teacher education hub — synchronized read model for the teaching dashboard.
 */
import mongoose from "mongoose";
import { Workspace } from "../models/Workspace.js";
import { User } from "../models/User.js";
import { ClassAssignment } from "../models/ClassAssignment.js";
import { ClassExam } from "../models/ClassExam.js";
import { WorkspaceEvent } from "../models/WorkspaceEvent.js";
import { EducationAnnouncement } from "../models/EducationAnnouncement.js";
import { EducationGrade } from "../models/EducationGrade.js";
import { AttendanceRecord } from "../models/AttendanceRecord.js";
import { EducationDocument } from "../models/EducationDocument.js";
import { AssignmentSubmission } from "../models/AssignmentSubmission.js";
import { ParentStudentRelation } from "../models/ParentStudentRelation.js";
import { TeacherNotification } from "../models/TeacherNotification.js";
import { TeacherParentNote } from "../models/TeacherParentNote.js";
import { EducationRequest } from "../models/EducationRequest.js";
import { EducationAssignment } from "../models/EducationAssignment.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import {
  resolveStudentClassWorkspace,
  buildFullStudentTimetable,
  getTodayTimetableSlots,
  getUpcomingTimetableSessions,
  SESSION_TYPE_COLORS,
  SESSION_TYPE_LABELS,
} from "./studentEducationService.js";
import {
  listWorkspaceStudents,
  computeClassAnalytics,
  computeExamGradeTable,
  computeGradeSummary,
} from "../utils/educationHelpers.js";
import {
  buildHierarchy,
  getDescendantWorkspaceIds,
  getTeacherScheduleAccess,
  normalizeScheduleInput,
} from "./educationAdminService.js";
import { resolveEducationRootWorkspaceId } from "./educationSyncService.js";
import { slotMatchesTeacher, filterTimetableForTeacher } from "../utils/timetableTeacherMatch.js";

function withId(doc) {
  if (!doc) return doc;
  if (Array.isArray(doc)) return doc.map(withId);
  const id = doc._id != null ? String(doc._id) : doc.id;
  return { ...doc, id };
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

/** Whether a timetable slot belongs to this teacher (assigned courses + name + exam responsibility). */
export { slotMatchesTeacher, filterTimetableForTeacher } from "../utils/timetableTeacherMatch.js";

/** All class workspaces where this teacher is enrolled (may teach multiple groups). */
export async function resolveTeacherClassWorkspaces(tenantId, anchorWorkspaceId, teacherUserId) {
  const descendantIds = await getDescendantWorkspaceIds(anchorWorkspaceId, tenantId);
  const oids = descendantIds.map((id) => new mongoose.Types.ObjectId(id));

  const accessRows = await UserWorkspaceAccess.find({
    tenantId,
    userId: teacherUserId,
    workspaceRole: "teacher",
    workspaceId: { $in: oids },
  })
    .select("workspaceId")
    .lean();

  const seen = new Set();
  const contexts = [];

  const tryAdd = async (wsId) => {
    const key = String(wsId);
    if (seen.has(key)) return;
    seen.add(key);
    const ctx = await resolveStudentClassWorkspace(tenantId, wsId);
    if (!ctx?.workspace?.schedule?.length) return;
    contexts.push(ctx);
  };

  for (const row of accessRows) {
    await tryAdd(row.workspaceId);
  }
  await tryAdd(anchorWorkspaceId);

  return contexts;
}

export async function buildTeacherTimetable(
  scope,
  { teachingCourses, canManageAll, teacherName, teacherUserId }
) {
  const now = new Date();
  const weekAhead = new Date(now.getTime() + 21 * 86400000);

  const contexts = teacherUserId
    ? await resolveTeacherClassWorkspaces(scope.tenantId, scope.workspaceId, teacherUserId)
    : [];

  if (!contexts.length) {
    const fallback = await resolveStudentClassWorkspace(scope.tenantId, scope.workspaceId);
    if (fallback?.workspace?.schedule?.length) contexts.push(fallback);
  }

  let allSlots = [];
  const classLabels = [];
  let hasOfficialTimetable = false;

  for (const classCtx of contexts) {
    const classWsId = classCtx.classWorkspaceId;
    const schedule = classCtx.workspace?.schedule ?? [];
    if (schedule.length) hasOfficialTimetable = true;
    classLabels.push(classCtx.className);

    const wsIds = [
      ...new Set([String(scope.workspaceId), String(classWsId)].filter(Boolean)),
    ].map((id) => new mongoose.Types.ObjectId(id));

    const [exams, workspaceEvents] = await Promise.all([
      ClassExam.find({
        tenantId: scope.tenantId,
        workspaceId: classWsId,
      })
        .sort({ scheduledAt: 1 })
        .lean(),
      WorkspaceEvent.find({
        tenantId: scope.tenantId,
        workspaceId: { $in: wsIds },
        startAt: { $lte: weekAhead },
        endAt: { $gte: now },
      })
        .sort({ startAt: 1 })
        .limit(40)
        .lean(),
    ]);

    let slots = buildFullStudentTimetable({
      schedule,
      exams: exams.map(withId),
      studentEvents: [],
      workspaceEvents,
    });

    slots = filterTimetableForTeacher(
      slots,
      teachingCourses,
      canManageAll,
      teacherName,
      teacherUserId
    ).map((s) => ({
      ...s,
      id: `${classWsId}-${s.id}`,
      className: classCtx.className,
    }));
    allSlots.push(...slots);
  }

  if (teacherUserId && !canManageAll) {
    const access = await getTeacherScheduleAccess(
      scope.tenantId,
      scope.workspaceId,
      teacherUserId
    );
    const personalSchedule = normalizeScheduleInput(access?.teacherSchedule ?? []).filter((slot) =>
      String(slot.subject ?? "").trim(),
    );
    if (personalSchedule.length > 0) {
      hasOfficialTimetable = true;
      let personalSlots = buildFullStudentTimetable({
        schedule: personalSchedule.map((slot) => ({
          ...slot,
          professorName: slot.professorName || teacherName,
        })),
        exams: [],
        studentEvents: [],
        workspaceEvents: [],
      }).map((s, i) => ({
        ...s,
        id: `teacher-personal-${i}-${s.id}`,
        source: "professor",
        className: s.className ?? personalSchedule.find((x) => x.subject === s.subject)?.className,
      }));
      personalSlots = filterTimetableForTeacher(
        personalSlots,
        teachingCourses,
        canManageAll,
        teacherName,
        teacherUserId
      );
      allSlots.push(...personalSlots);
    }
  }

  const seen = new Set();
  allSlots = allSlots.filter((s) => {
    const key = `${s.day}|${s.startTime}|${s.endTime}|${s.subject}|${s.className ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return Boolean(s.startTime && s.endTime);
  });

  allSlots.sort((a, b) => {
    const dayOrder = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
    const dayDiff = dayOrder.indexOf(a.day) - dayOrder.indexOf(b.day);
    if (dayDiff !== 0) return dayDiff;
    return String(a.startTime).localeCompare(String(b.startTime));
  });

  const ws = await Workspace.findById(scope.workspaceId).select("name").lean();
  /** Anchor workspace (department hub). Student groups appear on slots and in groupsSummary only. */
  const className = ws?.name?.trim() || "Department";
  const groupsSummary =
    classLabels.length > 0 ? [...new Set(classLabels)].join(" · ") : null;

  return {
    className,
    groupsSummary,
    teacherDisplayName: teacherName,
    classWorkspaceId:
      contexts.length === 1 && contexts[0]?.classWorkspaceId
        ? String(contexts[0].classWorkspaceId)
        : null,
    teachingCourses: teachingCourses === null ? null : teachingCourses ?? [],
    hasOfficialTimetable,
    slots: allSlots,
    todayClasses: getTodayTimetableSlots(allSlots, now),
    upcomingSessions: getUpcomingTimetableSessions(allSlots, now, 15),
    legend: Object.entries(SESSION_TYPE_COLORS).map(([key, color]) => ({
      sessionType: key,
      label: SESSION_TYPE_LABELS[key],
      color,
    })),
  };
}

export async function buildTeacherHub(req, scope, filters) {
  const {
    assignmentFilter,
    examFilter,
    eventFilter,
    gradeFilter,
    attendanceFilter,
    studentAssignmentFilter,
    documentFilter,
    teachingCourses,
    canManageAll,
  } = filters;

  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const teacherName = req.user.name ?? "Teacher";

  const students = await listWorkspaceStudents(scope.tenantId, scope.workspaceId);
  const studentIds = students.map((s) => s.userId);
  const studentNames = Object.fromEntries(students.map((s) => [String(s.userId), s.name]));

  const [
    classAssignments,
    classExams,
    events,
    announcements,
    grades,
    records,
    submissions,
    parentLinks,
    notifications,
    requests,
    studentNotes,
    timetable,
    documentCenter,
    announcementHistory,
  ] = await Promise.all([
    ClassAssignment.find(assignmentFilter).sort({ deadline: 1 }).lean(),
    ClassExam.find(examFilter).sort({ scheduledAt: 1 }).lean(),
    WorkspaceEvent.find(eventFilter).sort({ startAt: 1 }).limit(120).lean(),
    (async () => {
      const { listAnnouncementsForViewer } = await import("../utils/announcementAudience.js");
      return listAnnouncementsForViewer({
        tenantId: scope.tenantId,
        anchorWorkspaceId: scope.workspaceId,
        userId: req.user._id,
        workspaceRole: req.workspaceAccess?.workspaceRole ?? "teacher",
        limit: 20,
      });
    })(),
    EducationGrade.find(gradeFilter).lean(),
    AttendanceRecord.find(attendanceFilter).sort({ date: -1 }).limit(200).lean(),
    AssignmentSubmission.find({ ...scope, studentId: { $in: studentIds } }).lean(),
    ParentStudentRelation.find(scope).lean(),
    (async () => {
      const { resolveEducationHubWorkspaceIds } = await import("./educationSyncService.js");
      const wsIds = await resolveEducationHubWorkspaceIds(scope.tenantId, scope.workspaceId);
      return TeacherNotification.find({
        tenantId: scope.tenantId,
        workspaceId: { $in: wsIds },
        teacherId: req.user._id,
      })
        .sort({ createdAt: -1 })
        .limit(40)
        .lean();
    })(),
    EducationRequest.find({
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      requesterUserId: req.user._id,
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    TeacherParentNote.find({
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      teacherId: req.user._id,
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
    buildTeacherTimetable(scope, {
      teachingCourses,
      canManageAll,
      teacherName,
      teacherUserId: req.user._id,
    }),
    buildTeacherDocumentCenter(scope, {
      teachingCourses,
      canManageAll,
      teacherUserId: req.user._id,
    }),
    EducationAnnouncement.find({
      ...scope,
      createdBy: req.user._id,
    })
      .sort({ createdAt: -1 })
      .limit(80)
      .lean(),
  ]);

  const visibleAnnouncements = announcements;

  const classAssignmentIds = new Set(classAssignments.map((a) => String(a._id)));
  const scopedSubmissions = submissions.filter((s) =>
    classAssignmentIds.has(String(s.classAssignmentId))
  );

  const pendingReview = scopedSubmissions.filter(
    (s) => s.status === "submitted" || s.submittedAt
  );

  const todayFromTimetable = timetable.todayClasses;
  const todayFromEvents = events.filter(
    (e) => e.startAt >= todayStart && e.startAt <= todayEnd
  );

  const upcomingExams = classExams.filter(
    (e) => e.status !== "cancelled" && e.scheduledAt >= now
  );
  const pendingAssignments = classAssignments.filter((a) => a.deadline >= now);

  const analytics = computeClassAnalytics(
    classAssignments,
    scopedSubmissions,
    records,
    grades
  );

  const examsWithTables = classExams.map((exam) => ({
    ...exam,
    id: exam._id,
    gradeTable: computeExamGradeTable(exam, students, grades),
  }));

  const assignmentStats = await Promise.all(
    classAssignments.map(async (ca) => {
      const total = await EducationAssignment.countDocuments({
        ...scope,
        classAssignmentId: ca._id,
      });
      const submitted = await EducationAssignment.countDocuments({
        ...scope,
        classAssignmentId: ca._id,
        status: { $in: ["submitted", "graded", "late"] },
      });
      return {
        classAssignmentId: String(ca._id),
        title: ca.title,
        total,
        submitted,
        rate: total ? Math.round((submitted / total) * 1000) / 10 : 0,
      };
    })
  );

  const absenceAlerts = records.filter((r) => r.status === "absent").length;
  const gradesPendingValidation = grades.filter(
    (g) => g.validationStatus === "pending"
  ).length;
  const gradesApproved = grades.filter((g) => g.validationStatus === "approved").length;
  const activityHistory = [
    ...records.slice(0, 30).map((r) => ({
      id: `attendance-${r._id}`,
      type: "attendance",
      action: "Attendance created",
      title: r.sessionTitle || r.course,
      user: teacherName,
      at: r.updatedAt || r.createdAt || r.date,
    })),
    ...documentCenter.documents.slice(0, 30).map((d) => ({
      id: `document-${d.id}`,
      type: "document",
      action: "Resource uploaded",
      title: d.title,
      user: d.uploadedBy || teacherName,
      at: d.createdAt || d.uploadedAt,
    })),
    ...announcementHistory.slice(0, 30).map((a) => ({
      id: `announcement-${a._id}`,
      type: "announcement",
      action: a.status === "archived" ? "Announcement archived" : "Announcement published",
      title: a.title,
      user: teacherName,
      at: a.updatedAt || a.createdAt,
    })),
  ]
    .filter((a) => a.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 40);

  const noteStudentIds = [...new Set(studentNotes.map((n) => String(n.studentId)))];
  const noteStudents = noteStudentIds.length
    ? await User.find({ _id: { $in: noteStudentIds } }).select("name").lean()
    : [];
  const noteStudentNames = Object.fromEntries(
    noteStudents.map((u) => [String(u._id), u.name])
  );

  return {
    meta: {
      className: timetable.className,
      hasOfficialTimetable: timetable.hasOfficialTimetable,
      dataSource:
        classAssignments.length > 0 ||
        classExams.length > 0 ||
        timetable.slots.length > 0 ||
        documentCenter.documents.length > 0
          ? "live"
          : "empty",
    },
    stats: {
      studentsCount: students.length,
      pendingSubmissions: pendingReview.length,
      pendingGrading: classAssignments.filter((a) =>
        assignmentStats.some(
          (st) => st.classAssignmentId === String(a._id) && st.submitted > 0
        )
      ).length,
      upcomingExams: upcomingExams.length,
      classAttendanceRate: analytics.attendanceRate,
      averageGrade: analytics.averageGrade,
      submissionRate: analytics.submissionRate,
      absenceAlerts,
      gradesPendingValidation,
      gradesApproved,
      unreadMessages: 0,
      unreadNotifications: notifications.filter((n) => !n.readAt).length,
      openRequests: requests.filter((r) => r.status === "pending" || r.status === "under_review")
        .length,
    },
    timetable,
    students: students.map((s, i) => ({
      id: String(s.userId),
      name: s.name,
      email: s.email,
      status: i % 3 === 0 ? "offline" : "online",
    })),
    todayClasses: withId(todayFromTimetable),
    todaySchedule: withId(todayFromEvents),
    upcomingSessions: timetable.upcomingSessions,
    upcomingExams: withId(upcomingExams.slice(0, 6)),
    pendingAssignments: withId(pendingAssignments.slice(0, 6)),
    submissionsToReview: withId(pendingReview.slice(0, 10)),
    recentAnnouncements: withId(visibleAnnouncements.slice(0, 5)),
    announcementHistory: withId(announcementHistory),
    assignmentAnalytics: assignmentStats,
    classAssignments: withId(classAssignments),
    classExams: examsWithTables,
    events: withId(events),
    announcements: withId(visibleAnnouncements),
    attendance: {
      records: withId(records).map((r) => ({
        ...r,
        studentName: studentNames[String(r.studentId)] ?? "Student",
      })),
      summary: {
        rate: analytics.attendanceRate ?? 0,
        absences: records.filter((r) => r.status === "absent").length,
        late: records.filter((r) => r.status === "late").length,
        excused: records.filter((r) => r.status === "excused").length,
      },
    },
    grades: withId(grades),
    gradeSummary: computeGradeSummary(grades.filter((g) => g.validationStatus === "approved")),
    gradeWorkflow: {
      pending: grades.filter((g) => g.validationStatus === "pending").length,
      approved: grades.filter((g) => g.validationStatus === "approved").length,
      rejected: grades.filter((g) => g.validationStatus === "rejected").length,
      draft: grades.filter((g) => !g.validationStatus || g.validationStatus === "draft").length,
    },
    analytics,
    parentContacts: parentLinks,
    parentLinks: withId(
      parentLinks.map((l) => ({
        ...l,
        id: String(l._id),
        studentId: String(l.studentUserId),
        parentUserId: String(l.parentUserId),
      }))
    ),
    documents: documentCenter.documents,
    documentCenter,
    studentNotes: studentNotes.map((n) => ({
      id: String(n._id),
      studentId: String(n.studentId),
      studentName: noteStudentNames[String(n.studentId)] ?? "Student",
      title: n.title,
      body: n.body,
      createdAt: n.createdAt,
    })),
    requests: requests.map((r) => ({
      id: String(r._id),
      title: r.title,
      requestType: r.requestType,
      status: r.status,
      reviewerNote: r.reviewerNote,
      createdAt: r.createdAt,
      reviewedAt: r.reviewedAt,
    })),
    notifications: withId(notifications),
    activityHistory,
  };
}

/** Grades / groups available when publishing a document to a destination. */
export async function buildDocumentDestinations(scope, canManageAll) {
  const ws = await Workspace.findOne({ _id: scope.workspaceId, tenantId: scope.tenantId })
    .select("name type")
    .lean();
  const isGroup = ws?.type === "group" || ws?.type === "class";

  if (!canManageAll) {
    return {
      canPickDestinations: false,
      groups: isGroup
        ? [{ id: String(scope.workspaceId), name: ws?.name ?? "Current class", gradeName: null }]
        : [],
      grades: [],
    };
  }

  const rootId = await resolveEducationRootWorkspaceId(scope.tenantId, scope.workspaceId);
  const hierarchy = await buildHierarchy(scope.tenantId, rootId);
  if (!hierarchy) {
    return { canPickDestinations: true, groups: [], grades: [] };
  }

  const groups = [];
  for (const g of hierarchy.unassignedGroups ?? []) {
    groups.push({ id: g.id, name: g.name, gradeName: null });
  }
  for (const grade of hierarchy.grades ?? []) {
    for (const group of grade.groups ?? []) {
      groups.push({ id: group.id, name: group.name, gradeName: grade.name });
    }
  }

  return {
    canPickDestinations: true,
    groups,
    grades: (hierarchy.grades ?? []).map((g) => ({ id: g.id, name: g.name })),
  };
}

/** Teacher-facing document list (class-level, deduped by classDocumentId). */
export async function buildTeacherDocumentCenter(scope, { teachingCourses, canManageAll, teacherUserId }) {
  const subtreeIds = await getDescendantWorkspaceIds(scope.workspaceId, scope.tenantId);
  const workspaceIds = [...new Set([String(scope.workspaceId), ...subtreeIds.map(String)])].map(
    (id) => new mongoose.Types.ObjectId(id)
  );
  const filter = {
    tenantId: scope.tenantId,
    workspaceId: { $in: workspaceIds },
    classDocumentId: { $ne: null },
  };
  if (!canManageAll && teacherUserId) filter.uploadedByUserId = teacherUserId;

  const docs = await EducationDocument.find(filter).sort({ createdAt: -1 }).lean();
  const seen = new Set();
  const unique = [];

  for (const d of docs) {
    const key = String(d.classDocumentId);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!canManageAll && teachingCourses !== null && teachingCourses?.length) {
      if (!teachingCourses.includes(d.course)) continue;
    }
    unique.push({
      ...withId(d),
      downloadUrl: d.url || d.dataUrl || null,
      uploadedAt: d.createdAt,
    });
  }

  return {
    documents: unique,
    recent: unique.slice(0, 8),
  };
}
