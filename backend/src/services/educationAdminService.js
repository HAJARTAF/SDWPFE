/**
 * Education administration — hierarchy (grade/group workspaces), rollups, roster.
 */
import mongoose from "mongoose";
import { Workspace } from "../models/Workspace.js";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { ParentStudentRelation } from "../models/ParentStudentRelation.js";
import { ClassAssignment } from "../models/ClassAssignment.js";
import { ClassExam } from "../models/ClassExam.js";
import { AttendanceRecord } from "../models/AttendanceRecord.js";
import { EducationGrade } from "../models/EducationGrade.js";
import { EducationAnnouncement } from "../models/EducationAnnouncement.js";
import { WorkspaceEvent } from "../models/WorkspaceEvent.js";
import { AssignmentSubmission } from "../models/AssignmentSubmission.js";
import { Conversation } from "../models/Conversation.js";
import { listWorkspaceStudents } from "../utils/educationHelpers.js";
import { getSectorDashboardVisibility } from "../utils/sectorDashboard.js";
import { getDefaultResponsibilities } from "../utils/responsibilities.js";
import { DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE, WORKSPACE_ROLES } from "../utils/permissions.js";
import { Tenant } from "../models/Tenant.js";
import { slotMatchesTeacherStrict } from "../utils/timetableTeacherMatch.js";

const GROUP_TYPES = new Set(["group", "class"]);
const DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export async function getDescendantWorkspaceIds(rootWorkspaceId, tenantId) {
  const ids = [rootWorkspaceId];
  let frontier = [rootWorkspaceId];
  while (frontier.length) {
    const children = await Workspace.find({
      tenantId,
      parentWorkspaceId: { $in: frontier },
      archivedAt: null,
    })
      .select("_id")
      .lean();
    const childIds = children.map((c) => c._id);
    if (!childIds.length) break;
    ids.push(...childIds);
    frontier = childIds;
  }
  return ids.map(String);
}

export async function listMembersInWorkspaces(tenantId, workspaceIds, workspaceRole) {
  const oids = workspaceIds.map((id) => new mongoose.Types.ObjectId(id));
  const rows = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId: { $in: oids },
    workspaceRole,
  }).lean();
  const userIds = [...new Set(rows.map((r) => String(r.userId)))];
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select("name email").lean()
    : [];
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));
  return rows.map((r) => ({
    accessId: String(r._id),
    userId: String(r.userId),
    workspaceId: String(r.workspaceId),
    name: byId[String(r.userId)]?.name ?? "User",
    email: byId[String(r.userId)]?.email ?? "",
    teachingCourses: r.teachingCourses ?? [],
    workspaceRole: r.workspaceRole,
  }));
}

export async function countMembersByRole(tenantId, workspaceIds) {
  const oids = workspaceIds.map((id) => new mongoose.Types.ObjectId(id));
  const rows = await UserWorkspaceAccess.aggregate([
    { $match: { tenantId: new mongoose.Types.ObjectId(tenantId), workspaceId: { $in: oids } } },
    { $group: { _id: "$workspaceRole", count: { $sum: 1 } } },
  ]);
  const out = { student: 0, teacher: 0, viewer: 0, owner: 0, admin: 0, manager: 0, member: 0 };
  for (const r of rows) out[r._id] = r.count;
  return out;
}

export async function buildHierarchy(tenantId, rootWorkspaceId) {
  const root = await Workspace.findOne({ _id: rootWorkspaceId, tenantId }).lean();
  if (!root) return null;

  const descendantIds = await getDescendantWorkspaceIds(rootWorkspaceId, tenantId);
  const combined = await Workspace.find({
    tenantId,
    archivedAt: null,
    _id: { $in: descendantIds },
  })
    .sort({ type: 1, name: 1 })
    .lean();
  const byParent = {};
  for (const w of combined) {
    const pid = w.parentWorkspaceId ? String(w.parentWorkspaceId) : "root";
    if (!byParent[pid]) byParent[pid] = [];
    byParent[pid].push(w);
  }

  async function enrichGroup(ws) {
    const wsId = String(ws._id);
    const students = await UserWorkspaceAccess.countDocuments({
      tenantId,
      workspaceId: ws._id,
      workspaceRole: "student",
    });
    const teachers = await UserWorkspaceAccess.countDocuments({
      tenantId,
      workspaceId: ws._id,
      workspaceRole: "teacher",
    });
    const records = await AttendanceRecord.find({
      tenantId,
      workspaceId: ws._id,
    }).lean();
    const present = records.filter((r) => r.status === "present" || r.status === "excused").length;
    const attendanceRate = records.length
      ? Math.round((present / records.length) * 1000) / 10
      : null;

    const nextEvent = await WorkspaceEvent.findOne({
      tenantId,
      workspaceId: ws._id,
      startAt: { $gte: new Date() },
    })
      .sort({ startAt: 1 })
      .lean();

    return {
      id: wsId,
      name: ws.name,
      type: ws.type,
      description: ws.description ?? "",
      parentWorkspaceId: ws.parentWorkspaceId ? String(ws.parentWorkspaceId) : null,
      studentCount: students,
      teacherCount: teachers,
      attendanceRate,
      nextClass: nextEvent
        ? { title: nextEvent.title, startAt: nextEvent.startAt, course: nextEvent.course }
        : null,
    };
  }

  const grades = (byParent[String(rootWorkspaceId)] ?? []).filter((w) => w.type === "grade");
  const enrichedGrades = [];
  for (const grade of grades) {
    const groups = (byParent[String(grade._id)] ?? []).filter((w) => GROUP_TYPES.has(w.type));
    const enrichedGroups = await Promise.all(groups.map(enrichGroup));
    enrichedGrades.push({
      id: String(grade._id),
      name: grade.name,
      type: grade.type,
      description: grade.description ?? "",
      groups: enrichedGroups,
    });
  }

  const orphanGroups = (byParent[String(rootWorkspaceId)] ?? []).filter((w) => GROUP_TYPES.has(w.type));
  const enrichedOrphans = await Promise.all(orphanGroups.map(enrichGroup));

  return {
    root: { id: String(root._id), name: root.name, type: root.type },
    grades: enrichedGrades,
    unassignedGroups: enrichedOrphans,
  };
}

export async function aggregateAdminStats(tenantId, workspaceIds) {
  const scope = {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    workspaceId: { $in: workspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
  };
  const roleCounts = await countMembersByRole(tenantId, workspaceIds);
  const uniqueStudents = await UserWorkspaceAccess.distinct("userId", {
    ...scope,
    workspaceRole: "student",
  });
  const uniqueTeachers = await UserWorkspaceAccess.distinct("userId", {
    ...scope,
    workspaceRole: "teacher",
  });

  const groupCount = await Workspace.countDocuments({
    tenantId,
    _id: { $in: workspaceIds },
    type: { $in: ["group", "class"] },
    archivedAt: null,
  });

  const records = await AttendanceRecord.find(scope).lean();
  const present = records.filter((r) => r.status === "present" || r.status === "excused").length;
  const attendanceRate = records.length
    ? Math.round((present / records.length) * 1000) / 10
    : null;

  const upcomingExams = await ClassExam.countDocuments({
    ...scope,
    scheduledAt: { $gte: new Date() },
    status: { $ne: "cancelled" },
  });

  const announcements = await EducationAnnouncement.find(scope)
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  const events = await WorkspaceEvent.find({
    ...scope,
    startAt: { $gte: new Date() },
  })
    .sort({ startAt: 1 })
    .limit(8)
    .lean();

  const grades = await EducationGrade.find(scope).lean();
  const pct = grades
    .filter((g) => g.maxGrade > 0 && g.grade != null)
    .map((g) => (Number(g.grade) / Number(g.maxGrade)) * 100);
  const averagePerformance = pct.length
    ? Math.round((pct.reduce((a, b) => a + b, 0) / pct.length) * 10) / 10
    : null;

  const submissions = await AssignmentSubmission.countDocuments({
    ...scope,
    status: "submitted",
  });

  const { EducationRequest } = await import("../models/EducationRequest.js");
  const pendingRequests = await EducationRequest.countDocuments({
    ...scope,
    status: { $in: ["pending", "under_review"] },
  });
  const pendingGradeValidations = await EducationGrade.countDocuments({
    ...scope,
    validationStatus: "pending",
  });

  return {
    totalStudents: uniqueStudents.length,
    totalTeachers: uniqueTeachers.length,
    totalGroups: groupCount,
    attendanceRate,
    upcomingExams,
    pendingSubmissions: submissions,
    pendingRequests,
    pendingGradeValidations,
    averagePerformance,
    roleCounts,
    recentAnnouncements: announcements.map((a) => ({
      id: String(a._id),
      title: a.title,
      content: a.content,
      pinned: a.pinned,
      createdAt: a.createdAt,
      audience: a.audience ?? "all",
      audienceTargets: a.audienceTargets ?? [],
    })),
    upcomingEvents: events.map((e) => ({
      id: String(e._id),
      title: e.title,
      course: e.course,
      startAt: e.startAt,
      endAt: e.endAt,
      eventType: e.eventType,
    })),
  };
}

export async function getGroupDashboard(tenantId, groupWorkspaceId) {
  const group = await Workspace.findOne({ _id: groupWorkspaceId, tenantId }).lean();
  if (!group || !GROUP_TYPES.has(group.type)) return null;

  const students = await listMembersInWorkspaces(tenantId, [groupWorkspaceId], "student");
  const teachers = await listMembersInWorkspaces(tenantId, [groupWorkspaceId], "teacher");
  const scope = { tenantId, workspaceId: group._id };

  const studentOids = students.map((s) =>
    s.userId instanceof mongoose.Types.ObjectId ? s.userId : new mongoose.Types.ObjectId(s.userId),
  );
  const attendanceWorkspaceIds = [
    ...new Set([
      group._id,
      ...students.map((s) =>
        s.workspaceId instanceof mongoose.Types.ObjectId
          ? s.workspaceId
          : new mongoose.Types.ObjectId(s.workspaceId),
      ),
    ]),
  ];

  const [records, exams, assignments, grades, events] = await Promise.all([
    studentOids.length
      ? AttendanceRecord.find({
          tenantId,
          studentId: { $in: studentOids },
          workspaceId: { $in: attendanceWorkspaceIds },
        })
          .sort({ date: -1 })
          .limit(200)
          .lean()
      : Promise.resolve([]),
    ClassExam.find(scope).sort({ scheduledAt: 1 }).lean(),
    ClassAssignment.find(scope).sort({ deadline: 1 }).lean(),
    EducationGrade.find({ ...scope, studentId: { $in: students.map((s) => s.userId) } }).lean(),
    WorkspaceEvent.find(scope).sort({ startAt: 1 }).limit(40).lean(),
  ]);

  const studentIds = students.map((s) => s.userId);
  const submissions = await AssignmentSubmission.find({
    tenantId,
    workspaceId: group._id,
    studentId: { $in: studentIds },
  }).lean();

  const studentsEnriched = students.map((s) => {
    const rec = records.filter((r) => String(r.studentId) === s.userId);
    const present = rec.filter((r) => r.status === "present" || r.status === "excused").length;
    const sg = grades.filter((g) => String(g.studentId) === s.userId);
    const avg =
      sg.length && sg.every((g) => g.maxGrade > 0)
        ? Math.round(
            (sg.reduce((a, g) => a + (Number(g.grade) / Number(g.maxGrade)) * 100, 0) / sg.length) *
              10
          ) / 10
        : null;
    return {
      ...s,
      attendanceRate: rec.length ? Math.round((present / rec.length) * 1000) / 10 : null,
      averageGrade: avg,
      status: "online",
    };
  });

  const assignmentStats = await Promise.all(
    assignments.map(async (ca) => {
      const total = await UserWorkspaceAccess.countDocuments({
        tenantId,
        workspaceId: group._id,
        workspaceRole: "student",
      });
      const submitted = submissions.filter(
        (sub) => String(sub.classAssignmentId) === String(ca._id)
      ).length;
      return {
        id: String(ca._id),
        title: ca.title,
        course: ca.course,
        deadline: ca.deadline,
        submitted,
        total,
        rate: total ? Math.round((submitted / total) * 1000) / 10 : 0,
      };
    })
  );

  return {
    group: {
      id: String(group._id),
      name: group.name,
      type: group.type,
      description: group.description ?? "",
      schedule: group.schedule ?? [],
      parentWorkspaceId: group.parentWorkspaceId ? String(group.parentWorkspaceId) : null,
    },
    students: studentsEnriched,
    teachers,
    attendance: {
      records: records.map((r) => ({
        ...r,
        id: String(r._id),
        studentId: String(r.studentId),
        studentName:
          students.find((s) => String(s.userId) === String(r.studentId))?.name ?? "Student",
        justified: r.status === "excused",
        displayStatus: attendanceDisplayStatus(r.status),
      })),
      summary: summarizeAttendance(records),
    },
    exams: exams.map((e) => ({ ...e, id: String(e._id) })),
    assignments: assignmentStats,
    events: events.map((e) => ({ ...e, id: String(e._id) })),
    grades,
  };
}

function attendanceDisplayStatus(status) {
  if (status === "excused") return "justified";
  if (status === "present") return "present";
  if (status === "absent") return "absent";
  if (status === "late") return "late";
  return status ?? "";
}

function summarizeAttendance(records) {
  const present = records.filter((r) => r.status === "present").length;
  const justified = records.filter((r) => r.status === "excused").length;
  const absences = records.filter((r) => r.status === "absent").length;
  const late = records.filter((r) => r.status === "late").length;
  const countedPresent = present + justified;
  return {
    rate: records.length ? Math.round((countedPresent / records.length) * 1000) / 10 : 0,
    present,
    justified,
    absences,
    late,
  };
}

function summarizeAttendanceCells(cells) {
  const summary = { present: 0, absent: 0, late: 0, justified: 0 };
  for (const cell of cells) {
    if (!cell?.status) continue;
    if (cell.status === "present") summary.present += 1;
    else if (cell.status === "absent") summary.absent += 1;
    else if (cell.status === "late") summary.late += 1;
    else if (cell.status === "excused") summary.justified += 1;
  }
  return summary;
}

function startOfWeekMonday(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  return x;
}

/** Grade → groups tree for attendance navigation */
export async function getAttendanceGradeTree(tenantId, rootWorkspaceId) {
  const hierarchy = await buildHierarchy(tenantId, rootWorkspaceId);
  return {
    grades: hierarchy.grades.map((g) => ({
      id: g.id,
      name: g.name,
      groups: g.groups.map((gr) => ({
        id: gr.id,
        name: gr.name,
        studentCount: gr.studentCount,
        attendanceRate: gr.attendanceRate,
      })),
    })),
    unassignedGroups: hierarchy.unassignedGroups,
  };
}

const WEEKDAY_ABBR = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function buildSessionId(groupWorkspaceId, slot, scheduleIndex, startTime) {
  const day = String(slot.day ?? "mon");
  return `${groupWorkspaceId}-schedule-${day}-${scheduleIndex}-${startTime}`;
}

function legacySessionKey(dayKey, startTime, course) {
  return `${dayKey}|${String(startTime ?? "--").slice(0, 5)}|${normalizeCourseName(course)}`;
}

function normalizeCourseName(name) {
  return String(name ?? "")
    .trim()
    .toLowerCase();
}

function attendanceSeverity(status) {
  if (status === "absent") return 4;
  if (status === "late") return 3;
  if (status === "present") return 2;
  if (status === "excused") return 1;
  return 0;
}

function pickWorseStatus(current, next) {
  if (!current) return next;
  if (!next) return current;
  return attendanceSeverity(next.status) >= attendanceSeverity(current.status) ? next : current;
}

/** Weekly attendance matrix for one class/group — per course and time slot. */
export async function getGroupWeeklyAttendance(tenantId, groupWorkspaceId, weekStartInput) {
  const weekStart = startOfWeekMonday(weekStartInput ? new Date(weekStartInput) : new Date());
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const students = await listMembersInWorkspaces(tenantId, [groupWorkspaceId], "student");
  const studentOids = students.map((s) =>
    s.userId instanceof mongoose.Types.ObjectId ? s.userId : new mongoose.Types.ObjectId(s.userId),
  );
  const attendanceWorkspaceIds = [
    ...new Set([
      new mongoose.Types.ObjectId(groupWorkspaceId),
      ...students.map((s) =>
        s.workspaceId instanceof mongoose.Types.ObjectId
          ? s.workspaceId
          : new mongoose.Types.ObjectId(s.workspaceId),
      ),
    ]),
  ];

  const [records, group] = await Promise.all([
    studentOids.length
      ? AttendanceRecord.find({
          tenantId,
          studentId: { $in: studentOids },
          workspaceId: { $in: attendanceWorkspaceIds },
          date: { $gte: weekStart, $lt: weekEnd },
        }).lean()
      : Promise.resolve([]),
    Workspace.findOne({ _id: groupWorkspaceId, tenantId }).select("schedule").lean(),
  ]);

  const schedule = Array.isArray(group?.schedule) ? group.schedule : [];
  const groupIdStr = String(groupWorkspaceId);

  const dayLabels = [];
  for (let i = 0; i < WEEKDAY_ABBR.length; i++) {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    dayLabels.push({
      date: d.toISOString(),
      label: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i],
      key: d.toISOString().slice(0, 10),
      dayAbbr: WEEKDAY_ABBR[i],
    });
  }

  const sessions = [];
  const sessionByKey = {};

  for (let scheduleIndex = 0; scheduleIndex < schedule.length; scheduleIndex++) {
    const slot = schedule[scheduleIndex];
    const dayAbbr = String(slot.day ?? "").trim();
    const dl = dayLabels.find((d) => d.dayAbbr === dayAbbr);
    if (!dl) continue;

    const course = String(slot.subject ?? slot.title ?? "Course").trim();
    if (!course) continue;

    const startTime = String(slot.startTime ?? "08:00").slice(0, 5);
    const sessionId = buildSessionId(groupIdStr, slot, scheduleIndex, startTime);
    if (sessionByKey[sessionId]) continue;

    const session = {
      key: sessionId,
      sessionId,
      dayKey: dl.key,
      dayLabel: dl.label,
      label: slot.endTime ? `${startTime}–${String(slot.endTime).slice(0, 5)}` : startTime,
      course,
      startTime,
      endTime: slot.endTime ? String(slot.endTime).slice(0, 5) : undefined,
      courseType: slot.courseType ?? "cours",
    };
    sessionByKey[sessionId] = session;
    sessions.push(session);
  }

  sessions.sort((a, b) => {
    if (a.dayKey !== b.dayKey) return a.dayKey.localeCompare(b.dayKey);
    return String(a.startTime ?? "").localeCompare(String(b.startTime ?? ""));
  });

  function ensureSessionForRecord(dayKey, dayLabel, record) {
    const course = String(record.course ?? record.subject ?? "Course").trim();
    const startTime = String(record.startTime ?? "").slice(0, 5) || undefined;
    const sessionId = record.sessionId ? String(record.sessionId) : null;

    if (sessionId && sessionByKey[sessionId]) return sessionId;

    if (sessionId && !sessionByKey[sessionId]) {
      const session = {
        key: sessionId,
        sessionId,
        dayKey,
        dayLabel,
        label: startTime ?? course,
        course,
        startTime,
        endTime: record.endTime ? String(record.endTime).slice(0, 5) : undefined,
        fromRecord: true,
      };
      sessionByKey[sessionId] = session;
      sessions.push(session);
      sessions.sort((a, b) => {
        if (a.dayKey !== b.dayKey) return a.dayKey.localeCompare(b.dayKey);
        return String(a.startTime ?? "").localeCompare(String(b.startTime ?? ""));
      });
      return sessionId;
    }

    const legacyKey = legacySessionKey(dayKey, startTime ?? "--", course);
    if (sessionByKey[legacyKey]) return legacyKey;

    const timed = sessions.find(
      (s) =>
        s.dayKey === dayKey &&
        normalizeCourseName(s.course) === normalizeCourseName(course) &&
        (!startTime || s.startTime === startTime),
    );
    if (timed) return timed.key;

    const session = {
      key: legacyKey,
      sessionId: legacyKey,
      dayKey,
      dayLabel,
      label: startTime ?? course,
      course,
      startTime,
      fromRecord: true,
    };
    sessionByKey[legacyKey] = session;
    sessions.push(session);
    sessions.sort((a, b) => {
      if (a.dayKey !== b.dayKey) return a.dayKey.localeCompare(b.dayKey);
      return String(a.startTime ?? "").localeCompare(String(b.startTime ?? ""));
    });
    return legacyKey;
  }

  function resolveSessionKey(record) {
    const dayKey = new Date(record.date).toISOString().slice(0, 10);
    const dayLabel = dayLabels.find((d) => d.key === dayKey)?.label ?? dayKey;

    if (record.sessionId && sessionByKey[String(record.sessionId)]) {
      return String(record.sessionId);
    }

    const startTime = String(record.startTime ?? "").slice(0, 5);
    const courseNorm = normalizeCourseName(record.course);

    if (startTime) {
      const timed = sessions.find(
        (s) =>
          s.dayKey === dayKey &&
          s.startTime === startTime &&
          normalizeCourseName(s.course) === courseNorm,
      );
      if (timed) return timed.key;
    }

    if (record.sessionId) {
      return ensureSessionForRecord(dayKey, dayLabel, record);
    }

    return ensureSessionForRecord(dayKey, dayLabel, record);
  }

  const byStudent = {};
  for (const s of students) {
    byStudent[String(s.userId)] = {
      studentId: String(s.userId),
      studentName: s.name,
      days: Object.fromEntries(dayLabels.map((dl) => [dl.key, null])),
      sessions: Object.fromEntries(sessions.map((sess) => [sess.key, null])),
    };
  }

  for (const r of records) {
    const sid = String(r.studentId);
    if (!byStudent[sid]) continue;
    const sessionKey = resolveSessionKey(r);
    const cell = {
      status: r.status,
      displayStatus: attendanceDisplayStatus(r.status),
      note: r.note ?? "",
      justified: r.status === "excused",
      course: r.course,
      date: r.date,
      sessionId: r.sessionId ?? null,
      startTime: r.startTime ?? null,
      endTime: r.endTime ?? null,
      sessionTitle: r.sessionTitle ?? r.course,
    };
    byStudent[sid].sessions[sessionKey] = cell;
  }

  const rows = Object.values(byStudent).map((row) => ({
    ...row,
    summary: summarizeAttendanceCells(Object.values(row.sessions)),
  }));

  return {
    weekStart: weekStart.toISOString(),
    weekEnd: weekEnd.toISOString(),
    days: dayLabels,
    daysWithSessions: dayLabels.map((dl) => ({
      ...dl,
      sessions: sessions.filter((s) => s.dayKey === dl.key),
    })),
    sessions,
    rows,
    summary: summarizeAttendance(records),
  };
}

export async function listAllParents(tenantId, workspaceIds) {
  const relations = await ParentStudentRelation.find({
    tenantId,
    workspaceId: { $in: workspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
  }).lean();
  const parentIds = [...new Set(relations.map((r) => String(r.parentUserId)))];
  const users = parentIds.length
    ? await User.find({ _id: { $in: parentIds } }).select("name email").lean()
    : [];
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));
  return relations.map((r) => ({
    id: String(r._id),
    parentUserId: String(r.parentUserId),
    parentName: byId[String(r.parentUserId)]?.name ?? "Parent",
    parentEmail: byId[String(r.parentUserId)]?.email ?? r.contactEmail ?? "",
    contactPhone: r.contactPhone ?? "",
    emergencyContact: r.emergencyContact ?? "",
    address: r.address ?? "",
    studentUserId: String(r.studentUserId),
    relationship: r.relationship ?? "Parent",
    workspaceId: String(r.workspaceId),
  }));
}

export async function getClassTimetable(tenantId, groupWorkspaceId) {
  const group = await Workspace.findOne({ _id: groupWorkspaceId, tenantId }).lean();
  if (!group || !GROUP_TYPES.has(group.type)) return null;
  return {
    groupId: String(group._id),
    groupName: group.name,
    schedule: group.schedule ?? [],
  };
}

const VALID_SLOT_TYPES = new Set([
  "cours", "td", "tp", "exercise", "quiz", "exam", "oral", "workshop", "meeting", "event",
]);
const VALID_DAYS = new Set(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

export function normalizeScheduleInput(scheduleInput) {
  return (Array.isArray(scheduleInput) ? scheduleInput : []).map((slot) => ({
    day: VALID_DAYS.has(slot.day) ? slot.day : "mon",
    startTime: String(slot.startTime ?? "08:00").slice(0, 5),
    endTime: String(slot.endTime ?? "09:30").slice(0, 5),
    subject: String(slot.subject ?? slot.title ?? "Course").trim().slice(0, 120),
    room: String(slot.room ?? "").trim().slice(0, 80),
    professorName: String(slot.professorName ?? "").trim().slice(0, 80),
    courseType: VALID_SLOT_TYPES.has(slot.courseType) ? slot.courseType : "cours",
    title: String(slot.title ?? slot.subject ?? "").trim().slice(0, 200),
    description: String(slot.description ?? "").trim().slice(0, 500),
    className: String(slot.className ?? "").trim().slice(0, 120),
  }));
}

export async function updateClassSchedule(tenantId, groupWorkspaceId, scheduleInput) {
  const group = await Workspace.findOne({ _id: groupWorkspaceId, tenantId });
  if (!group || !GROUP_TYPES.has(group.type)) return null;

  group.schedule = normalizeScheduleInput(scheduleInput);
  await group.save();
  return group;
}

function toStoredScheduleSlot(slot) {
  const normalized = normalizeScheduleInput([slot])[0];
  return {
    day: normalized.day,
    startTime: normalized.startTime,
    endTime: normalized.endTime,
    subject: normalized.subject,
    room: normalized.room,
    professorName: normalized.professorName,
    courseType: normalized.courseType,
    title: normalized.title,
    description: normalized.description,
  };
}

/** Sessions from class timetables where this professor is assigned. */
export async function deriveTeacherScheduleFromClasses(
  tenantId,
  anchorWorkspaceId,
  teacherUserId,
  teacherName,
  teachingCourses = [],
) {
  const descendantIds = await getDescendantWorkspaceIds(anchorWorkspaceId, tenantId);
  const oids = descendantIds.map((id) => new mongoose.Types.ObjectId(id));
  const groups = await Workspace.find({
    tenantId,
    _id: { $in: oids },
    type: { $in: [...GROUP_TYPES] },
  })
    .select("name schedule")
    .lean();

  const schedule = [];
  for (const group of groups) {
    const normalized = normalizeScheduleInput(group.schedule ?? []);
    normalized.forEach((slot, sourceIndex) => {
      if (!String(slot.subject ?? "").trim()) return;
      if (!slotMatchesTeacherStrict(slot, teachingCourses, teacherName, teacherUserId)) return;
      schedule.push({
        ...slot,
        groupId: String(group._id),
        groupName: group.name,
        sourceIndex,
      });
    });
  }

  schedule.sort((a, b) => {
    const dayDiff = DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day);
    if (dayDiff !== 0) return dayDiff;
    return (a.startTime ?? "").localeCompare(b.startTime ?? "");
  });
  return schedule;
}

/** Teacher access row used for department-built professor timetables. */
export async function getTeacherScheduleAccess(tenantId, anchorWorkspaceId, teacherUserId) {
  const descendantIds = await getDescendantWorkspaceIds(anchorWorkspaceId, tenantId);
  const anchorOid = new mongoose.Types.ObjectId(anchorWorkspaceId);
  const scopeOids = [
    anchorOid,
    ...descendantIds.map((id) => new mongoose.Types.ObjectId(id)),
  ];

  let access = await UserWorkspaceAccess.findOne({
    tenantId,
    userId: teacherUserId,
    workspaceRole: "teacher",
    workspaceId: anchorOid,
  });
  if (!access) {
    access = await UserWorkspaceAccess.findOne({
      tenantId,
      userId: teacherUserId,
      workspaceRole: "teacher",
      workspaceId: { $in: scopeOids },
    }).sort({ createdAt: 1 });
  }
  return access;
}

export async function getTeacherTimetableAdmin(tenantId, anchorWorkspaceId, teacherUserId) {
  const user = await User.findById(teacherUserId).select("name tenantId").lean();
  if (!user || String(user.tenantId) !== String(tenantId)) return null;

  const access = await getTeacherScheduleAccess(tenantId, anchorWorkspaceId, teacherUserId);
  const teachingCourses = access?.teachingCourses ?? [];
  const schedule = await deriveTeacherScheduleFromClasses(
    tenantId,
    anchorWorkspaceId,
    teacherUserId,
    user.name ?? "Teacher",
    teachingCourses,
  );

  return {
    teacherId: String(teacherUserId),
    teacherName: user.name ?? "Teacher",
    teachingCourses,
    schedule,
    derivedFromClasses: true,
    accessWorkspaceId: access ? String(access.workspaceId) : null,
  };
}

export async function updateTeacherTimetableAdmin(
  tenantId,
  anchorWorkspaceId,
  teacherUserId,
  scheduleInput,
  { invitedBy, sector = "education" } = {},
) {
  const user = await User.findById(teacherUserId).select("name tenantId").lean();
  if (!user || String(user.tenantId) !== String(tenantId)) return null;

  const teacherName = user.name ?? "Teacher";
  const access = await getTeacherScheduleAccess(tenantId, anchorWorkspaceId, teacherUserId);
  const teachingCourses = access?.teachingCourses ?? [];
  const incoming = Array.isArray(scheduleInput) ? scheduleInput : [];

  const updatesByGroup = new Map();
  for (const raw of incoming) {
    const groupId = raw?.groupId ? String(raw.groupId) : "";
    const sourceIndex = Number(raw?.sourceIndex);
    if (!groupId || !Number.isInteger(sourceIndex) || sourceIndex < 0) continue;
    if (!updatesByGroup.has(groupId)) updatesByGroup.set(groupId, []);
    updatesByGroup.get(groupId).push({ sourceIndex, slot: raw });
  }

  for (const [groupId, updates] of updatesByGroup) {
    const group = await Workspace.findOne({
      _id: groupId,
      tenantId,
      type: { $in: [...GROUP_TYPES] },
    });
    if (!group) continue;

    const schedule = normalizeScheduleInput(group.schedule ?? []);
    for (const { sourceIndex, slot } of updates) {
      if (sourceIndex >= schedule.length) continue;
      const existing = schedule[sourceIndex];
      if (!slotMatchesTeacherStrict(existing, teachingCourses, teacherName, teacherUserId)) continue;
      schedule[sourceIndex] = toStoredScheduleSlot({
        ...existing,
        day: slot.day ?? existing.day,
        startTime: slot.startTime ?? existing.startTime,
        endTime: slot.endTime ?? existing.endTime,
        subject: slot.subject ?? existing.subject,
        room: slot.room ?? existing.room,
        courseType: slot.courseType ?? existing.courseType,
        professorName: existing.professorName || teacherName,
      });
    }
    group.schedule = schedule;
    await group.save();
  }

  const schedule = await deriveTeacherScheduleFromClasses(
    tenantId,
    anchorWorkspaceId,
    teacherUserId,
    teacherName,
    teachingCourses,
  );

  return {
    teacherId: String(teacherUserId),
    teacherName,
    teachingCourses,
    schedule,
    derivedFromClasses: true,
    accessWorkspaceId: access ? String(access.workspaceId) : null,
  };
}

export async function transferStudentBetweenClasses({ tenantId, userId, fromWorkspaceId, toWorkspaceId }) {
  const fromAccess = await UserWorkspaceAccess.findOne({
    tenantId,
    userId,
    workspaceId: fromWorkspaceId,
    workspaceRole: "student",
  });
  if (!fromAccess) return { error: "not_found" };

  const toGroup = await Workspace.findOne({
    _id: toWorkspaceId,
    tenantId,
    type: { $in: ["group", "class"] },
  });
  if (!toGroup) return { error: "invalid_target" };

  await UserWorkspaceAccess.findOneAndUpdate(
    { userId, workspaceId: toWorkspaceId },
    {
      $setOnInsert: { tenantId, invitedBy: fromAccess.invitedBy },
      $set: {
        workspaceRole: "student",
        permissions: fromAccess.permissions,
        dashboardVisibility: fromAccess.dashboardVisibility,
        responsibilities: fromAccess.responsibilities,
      },
    },
    { upsert: true, new: true }
  );
  await fromAccess.deleteOne();

  await ParentStudentRelation.updateMany(
    { tenantId, studentUserId: userId, workspaceId: fromWorkspaceId },
    { $set: { workspaceId: toWorkspaceId } }
  );

  await Conversation.updateOne(
    { workspaceId: toWorkspaceId, type: "workspace" },
    { $addToSet: { participants: userId } }
  );

  return { ok: true, toWorkspaceId: String(toWorkspaceId) };
}

export async function listPendingGradeValidations(tenantId, workspaceIds) {
  const scope = {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    workspaceId: { $in: workspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
    validationStatus: "pending",
  };
  const grades = await EducationGrade.find(scope).sort({ submittedForValidationAt: -1 }).limit(100).lean();
  const studentIds = [...new Set(grades.map((g) => g.studentId))];
  const students = studentIds.length
    ? await User.find({ _id: { $in: studentIds } }).select("name").lean()
    : [];
  const studentNames = Object.fromEntries(students.map((s) => [String(s._id), s.name]));
  const wsDocs = await Workspace.find({ _id: { $in: workspaceIds } }).select("name").lean();
  const wsNames = Object.fromEntries(wsDocs.map((w) => [String(w._id), w.name]));

  return grades.map((g) => ({
    id: String(g._id),
    title: g.title,
    subject: g.subject,
    grade: g.grade,
    maxGrade: g.maxGrade,
    coefficient: g.coefficient ?? 1,
    studentId: String(g.studentId),
    studentName: studentNames[String(g.studentId)] ?? "Student",
    workspaceId: String(g.workspaceId),
    className: wsNames[String(g.workspaceId)] ?? "—",
    validationStatus: g.validationStatus,
    submittedForValidationAt: g.submittedForValidationAt,
    teacherComment: g.comment,
  }));
}

/** All grades in department scope for Excel export. */
export async function listGradesForExcelExport(tenantId, workspaceIds) {
  const tenantOid = new mongoose.Types.ObjectId(tenantId);
  const wsOids = workspaceIds.map((id) => new mongoose.Types.ObjectId(id));
  const grades = await EducationGrade.find({
    tenantId: tenantOid,
    workspaceId: { $in: wsOids },
  })
    .sort({ updatedAt: -1 })
    .limit(5000)
    .lean();

  const studentIds = [...new Set(grades.map((g) => String(g.studentId)))];
  const students = studentIds.length
    ? await User.find({ _id: { $in: studentIds } }).select("name email").lean()
    : [];
  const studentById = Object.fromEntries(students.map((s) => [String(s._id), s]));

  const wsDocs = await Workspace.find({ _id: { $in: wsOids } }).select("name type").lean();
  const wsNames = Object.fromEntries(wsDocs.map((w) => [String(w._id), w.name]));

  return grades.map((g) => ({
    id: String(g._id),
    title: g.title,
    subject: g.subject,
    grade: g.grade,
    maxGrade: g.maxGrade,
    coefficient: g.coefficient ?? 1,
    comment: g.comment ?? "",
    studentId: String(g.studentId),
    studentEmail: studentById[String(g.studentId)]?.email ?? "",
    studentName: studentById[String(g.studentId)]?.name ?? "Student",
    workspaceId: String(g.workspaceId),
    className: wsNames[String(g.workspaceId)] ?? "—",
    validationStatus: g.validationStatus ?? "draft",
  }));
}

/** Map a workspace id to a class/group workspace (or first class under a grade/department). */
export async function resolveTargetClassWorkspace(tenantId, workspaceId) {
  if (!workspaceId || !mongoose.isValidObjectId(workspaceId)) return null;
  const tenantOid = new mongoose.Types.ObjectId(tenantId);
  const ws = await Workspace.findOne({ _id: workspaceId, tenantId: tenantOid }).lean();
  if (!ws) return null;
  if (GROUP_TYPES.has(ws.type)) return ws;

  const descendantIds = await getDescendantWorkspaceIds(workspaceId, tenantId);
  const childClass = await Workspace.findOne({
    tenantId: tenantOid,
    _id: { $in: descendantIds.map((id) => new mongoose.Types.ObjectId(id)) },
    type: { $in: ["group", "class"] },
    archivedAt: null,
  })
    .sort({ name: 1 })
    .lean();
  return childClass;
}

/** Load a user who is a student in this tenant (repairs missing user.tenantId on access rows). */
export async function resolveStudentUserInTenant(tenantId, studentUserId, options = {}) {
  if (!studentUserId || !mongoose.isValidObjectId(studentUserId)) return null;

  const tenantOid = new mongoose.Types.ObjectId(tenantId);
  const studentOid = new mongoose.Types.ObjectId(studentUserId);
  const { scopeWorkspaceIds = [] } = options;

  let membership = await UserWorkspaceAccess.findOne({
    tenantId: tenantOid,
    userId: studentOid,
    workspaceRole: WORKSPACE_ROLES.STUDENT,
  }).lean();

  if (!membership && scopeWorkspaceIds.length) {
    membership = await UserWorkspaceAccess.findOne({
      userId: studentOid,
      workspaceId: { $in: scopeWorkspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
      workspaceRole: WORKSPACE_ROLES.STUDENT,
    }).lean();
    if (membership && (!membership.tenantId || String(membership.tenantId) !== String(tenantId))) {
      await UserWorkspaceAccess.updateOne({ _id: membership._id }, { $set: { tenantId: tenantOid } });
      membership.tenantId = tenantOid;
    }
  }

  if (!membership) {
    const tenantWorkspaces = await Workspace.find({ tenantId: tenantOid }).select("_id").lean();
    if (tenantWorkspaces.length) {
      membership = await UserWorkspaceAccess.findOne({
        userId: studentOid,
        workspaceId: { $in: tenantWorkspaces.map((w) => w._id) },
        workspaceRole: WORKSPACE_ROLES.STUDENT,
      }).lean();
      if (membership && (!membership.tenantId || String(membership.tenantId) !== String(tenantId))) {
        await UserWorkspaceAccess.updateOne({ _id: membership._id }, { $set: { tenantId: tenantOid } });
        membership.tenantId = tenantOid;
      }
    }
  }

  if (!membership) return null;

  const student = await User.findById(studentOid).select("name email tenantId");
  if (!student) return null;

  if (student.tenantId && String(student.tenantId) !== String(tenantId)) return null;

  if (!student.tenantId) {
    student.tenantId = tenantId;
    await student.save();
  }

  return { student, membership };
}

/** True when the student belongs to this school and appears in the admin workspace tree. */
export async function isStudentInSchoolScope(tenantId, scopeWorkspaceIds, studentUserId) {
  if (!studentUserId || !mongoose.isValidObjectId(studentUserId)) return false;

  const studentOid = new mongoose.Types.ObjectId(studentUserId);
  const tenantOid = new mongoose.Types.ObjectId(tenantId);
  const scopeOids = scopeWorkspaceIds.map((id) => new mongoose.Types.ObjectId(id));

  const inScope = await UserWorkspaceAccess.exists({
    userId: studentOid,
    workspaceId: { $in: scopeOids },
    workspaceRole: WORKSPACE_ROLES.STUDENT,
  });
  if (inScope) return true;

  const student = await User.findById(studentOid).select("tenantId").lean();
  return Boolean(student?.tenantId && String(student.tenantId) === String(tenantId));
}

async function enrollStudentInClass(tenantId, studentUserId, classWorkspace, invitedBy) {
  const tenant = await Tenant.findById(tenantId).select("sector");
  const sector = tenant?.sector ?? "education";

  const student = await User.findById(studentUserId);
  if (!student) return null;
  if (student.tenantId && String(student.tenantId) !== String(tenantId)) return null;
  if (!student.tenantId) {
    student.tenantId = tenantId;
    await student.save();
  }

  const access = await UserWorkspaceAccess.findOneAndUpdate(
    { userId: studentUserId, workspaceId: classWorkspace._id },
    {
      $setOnInsert: { tenantId, invitedBy: invitedBy ?? null },
      $set: {
        workspaceRole: WORKSPACE_ROLES.STUDENT,
        permissions: DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[WORKSPACE_ROLES.STUDENT] ?? [],
        dashboardVisibility: getSectorDashboardVisibility(sector, WORKSPACE_ROLES.STUDENT),
        responsibilities: getDefaultResponsibilities(sector, WORKSPACE_ROLES.STUDENT),
      },
    },
    { upsert: true, new: true }
  );

  const conv = await Conversation.findOne({
    tenantId,
    workspaceId: classWorkspace._id,
    type: "workspace",
  });
  if (conv) {
    await Conversation.updateOne(
      { _id: conv._id },
      { $addToSet: { participants: studentUserId } }
    );
  } else {
    await Conversation.create({
      tenantId,
      workspaceId: classWorkspace._id,
      type: "workspace",
      channelKind: "general",
      name: classWorkspace.name,
      participants: [studentUserId],
      createdBy: invitedBy,
    });
  }

  // Backfill per-student artifacts (exams/assignments/documents/events) for newly added students.
  // Without this, late-enrolled students won't see items that were fanned out earlier.
  try {
    const { backfillStudentEducationOnEnrollment } = await import("./studentEducationService.js");
    await backfillStudentEducationOnEnrollment({
      tenantId,
      workspaceId: classWorkspace._id,
      studentId: studentUserId,
    });
  } catch (e) {
    // Non-fatal: enrollment should still succeed even if backfill fails.
    // The student can still be backfilled later by re-enrolling or via future admin tooling.
  }

  return access;
}

/**
 * Resolve the class workspace for a student. Auto-enrolls in the target class when needed.
 */
export async function resolveStudentClassEnrollment(
  tenantId,
  studentUserId,
  preferredGroupId,
  options = {}
) {
  const { invitedBy, autoEnroll = true } = options;
  const tenantOid = new mongoose.Types.ObjectId(tenantId);
  const studentOid = new mongoose.Types.ObjectId(studentUserId);

  const targetClass = preferredGroupId
    ? await resolveTargetClassWorkspace(tenantId, preferredGroupId)
    : null;

  const enrollments = await UserWorkspaceAccess.find({
    tenantId: tenantOid,
    userId: studentOid,
    workspaceRole: "student",
  }).lean();

  const classEnrollments = [];
  for (const row of enrollments) {
    const ws = await Workspace.findOne({
      _id: row.workspaceId,
      tenantId: tenantOid,
      type: { $in: ["group", "class"] },
    }).lean();
    if (ws) classEnrollments.push({ access: row, workspace: ws });
  }

  if (targetClass) {
    const match = classEnrollments.find(
      (e) => String(e.workspace._id) === String(targetClass._id)
    );
    if (match) {
      return { group: match.workspace, access: match.access, autoEnrolled: false };
    }
    if (autoEnroll) {
      const access = await enrollStudentInClass(
        tenantId,
        studentOid,
        targetClass,
        invitedBy
      );
      if (!access) return null;
      return { group: targetClass, access, autoEnrolled: true };
    }
  }

  if (classEnrollments.length >= 1) {
    const pick = classEnrollments[0];
    return { group: pick.workspace, access: pick.access, autoEnrolled: false };
  }

  if (!targetClass && autoEnroll) {
    const anyClass = await Workspace.findOne({
      tenantId: tenantOid,
      type: { $in: ["group", "class"] },
      archivedAt: null,
    })
      .sort({ name: 1 })
      .lean();
    if (anyClass) {
      const access = await enrollStudentInClass(tenantId, studentOid, anyClass, invitedBy);
      if (!access) return null;
      return { group: anyClass, access, autoEnrolled: true };
    }
  }

  return null;
}

export async function countAdminOperations(tenantId, workspaceIds) {
  const scope = {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    workspaceId: { $in: workspaceIds.map((id) => new mongoose.Types.ObjectId(id)) },
  };
  const { EducationRequest } = await import("../models/EducationRequest.js");
  const [pendingRequests, pendingGrades] = await Promise.all([
    EducationRequest.countDocuments({ ...scope, status: { $in: ["pending", "under_review"] } }),
    EducationGrade.countDocuments({ ...scope, validationStatus: "pending" }),
  ]);
  return { pendingRequests, pendingGrades };
}
