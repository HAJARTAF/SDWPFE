/**
 * Student education hub — synchronized read model for the student dashboard.
 * Academic data originates from administration (timetable, parents) and professors
 * (assignments, grades, attendance, documents).
 */
import mongoose from "mongoose";
import { Workspace } from "../models/Workspace.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";
import { EducationAssignment } from "../models/EducationAssignment.js";
import { EducationGrade } from "../models/EducationGrade.js";
import { EducationExam } from "../models/EducationExam.js";
import { AttendanceRecord } from "../models/AttendanceRecord.js";
import { EducationDocument } from "../models/EducationDocument.js";
import { StudentNotification } from "../models/StudentNotification.js";
import { StudentEvent } from "../models/StudentEvent.js";
import { EducationAnnouncement } from "../models/EducationAnnouncement.js";
import { ParentStudentRelation } from "../models/ParentStudentRelation.js";
import { ClassExam } from "../models/ClassExam.js";
import { WorkspaceEvent } from "../models/WorkspaceEvent.js";
import { computeGradeSummary, listWorkspaceStudents } from "../utils/educationHelpers.js";
import { buildStudentDocumentCenter } from "./educationDocumentService.js";
import { ClassAssignment } from "../models/ClassAssignment.js";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const JS_DAY_TO_KEY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const DAY_ALIASES = {
  mon: "mon",
  monday: "mon",
  lun: "mon",
  lundi: "mon",
  tue: "tue",
  tuesday: "tue",
  mar: "tue",
  mardi: "tue",
  wed: "wed",
  wednesday: "wed",
  mer: "wed",
  mercredi: "wed",
  thu: "thu",
  thursday: "thu",
  jeu: "thu",
  jeudi: "thu",
  fri: "fri",
  friday: "fri",
  ven: "fri",
  vendredi: "fri",
  sat: "sat",
  saturday: "sat",
  sam: "sat",
  samedi: "sat",
  sun: "sun",
  sunday: "sun",
  dim: "sun",
  dimanche: "sun",
};

function normalizeScheduleDay(day, occursOn) {
  if (day != null && String(day).trim() !== "") {
    const alias = DAY_ALIASES[String(day).trim().toLowerCase()];
    if (alias) return alias;
    const numeric = Number(day);
    if (Number.isInteger(numeric) && numeric >= 0 && numeric <= 6) {
      return JS_DAY_TO_KEY[numeric];
    }
  }
  if (occursOn) {
    const parsed = new Date(occursOn);
    if (!Number.isNaN(parsed.getTime())) return JS_DAY_TO_KEY[parsed.getDay()];
  }
  return JS_DAY_TO_KEY[1];
}

/** Session type colors — academic weekly planner */
export const SESSION_TYPE_COLORS = {
  cours: "#3b82f6",
  td: "#22c55e",
  tp: "#f97316",
  exercise: "#14b8a6",
  quiz: "#eab308",
  exam: "#ef4444",
  oral: "#a855f7",
  workshop: "#ec4899",
  meeting: "#64748b",
  event: "#6366f1",
};

export const SESSION_TYPE_LABELS = {
  cours: "Course",
  td: "TD",
  tp: "TP",
  exercise: "Exercise",
  quiz: "Quiz",
  exam: "Exam",
  oral: "Oral",
  workshop: "Workshop",
  meeting: "Meeting",
  event: "Special event",
};

function withId(doc) {
  if (!doc) return doc;
  const id = doc._id != null ? String(doc._id) : doc.id;
  return { ...doc, id };
}

function parseTimeMinutes(t) {
  if (!t || typeof t !== "string") return 0;
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function todayDayKey(date = new Date()) {
  return JS_DAY_TO_KEY[date.getDay()];
}

/** Find the nearest workspace (self, ancestor, or descendant) that owns a non-empty schedule. */
async function findWorkspaceWithSchedule(tenantId, startWorkspaceId) {
  let cur = await Workspace.findOne({ _id: startWorkspaceId, tenantId, archivedAt: null }).lean();
  if (!cur) return null;

  while (cur) {
    if (Array.isArray(cur.schedule) && cur.schedule.length > 0) return cur;
    if (!cur.parentWorkspaceId) break;
    cur = await Workspace.findOne({
      _id: cur.parentWorkspaceId,
      tenantId,
      archivedAt: null,
    }).lean();
  }

  const { getDescendantWorkspaceIds } = await import("./educationAdminService.js");
  const descendantIds = await getDescendantWorkspaceIds(startWorkspaceId, tenantId);
  const candidateIds = descendantIds
    .filter((id) => String(id) !== String(startWorkspaceId))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (!candidateIds.length) return null;

  const withSchedule = await Workspace.find({
    _id: { $in: candidateIds },
    tenantId,
    archivedAt: null,
    "schedule.0": { $exists: true },
  }).lean();

  if (!withSchedule.length) return null;
  const group = withSchedule.find((w) => w.type === "group" || w.type === "class");
  return group ?? withSchedule[0];
}

/** Resolve workspace that holds the official weekly timetable (class/group). */
export async function resolveStudentClassWorkspace(tenantId, workspaceId) {
  let cur = await Workspace.findOne({ _id: workspaceId, tenantId, archivedAt: null }).lean();
  if (!cur) return null;

  const scheduled = await findWorkspaceWithSchedule(tenantId, workspaceId);
  if (scheduled) {
    return {
      workspace: scheduled,
      classWorkspaceId: scheduled._id,
      className: scheduled.name,
    };
  }

  const chain = [cur];
  while (cur.parentWorkspaceId) {
    cur = await Workspace.findOne({
      _id: cur.parentWorkspaceId,
      tenantId,
      archivedAt: null,
    }).lean();
    if (!cur) break;
    chain.push(cur);
  }

  const group = chain.find((w) => w.type === "group" || w.type === "class");
  const fallback = group ?? chain[0];
  return {
    workspace: fallback,
    classWorkspaceId: fallback?._id,
    className: fallback?.name ?? "Class",
  };
}

/**
 * Workspace ids where timetable data may live: student's enrollment workspace, education hub
 * anchors (dept root + resolved class timetable owner), and ancestors up to the tenant root —
 * so exams/events on the group workspace still resolve when the official schedule lives on a parent.
 */
export async function resolveTimetableWorkspaceObjectIds(
  tenantId,
  enrollmentWorkspaceId,
  classWorkspaceId,
) {
  const { resolveEducationHubWorkspaceIds } = await import("./educationSyncService.js");
  const uniq = new Set();

  function add(val) {
    if (val == null) return;
    uniq.add(String(val));
  }

  try {
    const hubIds = await resolveEducationHubWorkspaceIds(tenantId, enrollmentWorkspaceId);
    hubIds.forEach((id) => add(id));
  } catch (_) {
    /* ignore */
  }

  add(enrollmentWorkspaceId);
  add(classWorkspaceId);

  let cur = await Workspace.findOne({ _id: enrollmentWorkspaceId, tenantId })
    .select("_id parentWorkspaceId")
    .lean();

  for (let depth = 0; depth < 24 && cur; depth++) {
    add(cur._id);
    if (!cur.parentWorkspaceId) break;
    cur = await Workspace.findOne({ _id: cur.parentWorkspaceId, tenantId })
      .select("_id parentWorkspaceId")
      .lean();
  }

  return [...uniq].map((id) => new mongoose.Types.ObjectId(id));
}

/** Drop workspace calendar rows already mirrored onto this student's fan-out agenda. */
export function workspaceEventsDedupedAgainstStudentMirror(workspaceEventsLean, studentEventsLean) {
  const linkedIds = new Set(
    studentEventsLean
      .map((ev) => (ev.workspaceEventId ? String(ev.workspaceEventId) : null))
      .filter(Boolean),
  );
  if (!linkedIds.size) return workspaceEventsLean;
  return workspaceEventsLean.filter((w) => !linkedIds.has(String(w._id)));
}

function formatTimeFromDate(d) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function normalizeSessionType(raw, eventType, hintText = "") {
  const aliases = {
    course: "cours",
    lecture: "cours",
    class: "cours",
    courses: "cours",
    td: "td",
    tp: "tp",
    exercises: "exercise",
    exercise: "exercise",
    quiz: "quiz",
    exam: "exam",
    midterm: "exam",
    final: "exam",
    oral: "oral",
    presentation: "oral",
    workshop: "workshop",
    meeting: "meeting",
    event: "event",
    assignment: "exercise",
    lab: "tp",
    laboratory: "tp",
    practical: "tp",
  };

  const et = String(eventType ?? "").trim().toLowerCase();
  const rs = String(raw ?? "").trim().toLowerCase();
  const blob = `${String(hintText ?? "").toLowerCase()} ${rs}`;

  if (SESSION_TYPE_COLORS[et]) return et;
  if (SESSION_TYPE_COLORS[rs]) return rs;
  if (aliases[et]) return aliases[et];
  if (aliases[rs]) return aliases[rs];

  if (
    /\btw\b|^tp\b|travaux\s*pratiques|\bpratique\b|\blab\b|\blab |\batelier\b|\bhands[-\s]on\b/.test(
      blob,
    )
  )
    return "tp";
  if (/\btd\b|travaux\s*dirig|dirig[eé]/.test(blob)) return "td";
  if (/\bquiz\b/.test(blob)) return "quiz";
  if (/\bexam(en)?\b|contr[oô]le\b|\btests?\b|\bevaluation\b|\bévaluation\b/.test(blob))
    return "exam";

  const single = String(raw || eventType || "cours").toLowerCase();
  if (aliases[single]) return aliases[single];
  if (SESSION_TYPE_COLORS[single]) return single;
  return "cours";
}

function slotBase({
  id,
  source,
  day,
  startTime,
  endTime,
  subject,
  title,
  professorName,
  room,
  sessionType,
  occursOn,
  description,
  recurring = false,
  meta = {},
}) {
  const courseType = normalizeSessionType(sessionType);
  return {
    id,
    source,
    day,
    startTime,
    endTime,
    subject: subject || title || "Session",
    title: title || subject,
    professorName: professorName ?? "",
    room: room ?? "",
    sessionType: courseType,
    courseType,
    sessionTypeLabel: SESSION_TYPE_LABELS[courseType] ?? courseType,
    color: SESSION_TYPE_COLORS[courseType] ?? SESSION_TYPE_COLORS.cours,
    occursOn: occursOn ?? null,
    recurring,
    description: description ?? "",
    ...meta,
  };
}

/** Merge fan-out rows with canonical ClassExam docs so the grid never misses an exam. */
export function mergeEducationAndClassExamsForTimetable(educationExamsLean, classExamsLean) {
  const merged = [...(educationExamsLean ?? [])];
  const covered = new Set(
    merged.map((e) => (e.classExamId ? String(e.classExamId) : null)).filter(Boolean)
  );
  for (const ce of classExamsLean ?? []) {
    if (!ce?._id) continue;
    if (covered.has(String(ce._id))) continue;
    merged.push(ce);
    covered.add(String(ce._id));
  }
  return merged;
}

/** Full weekly academic timetable: admin schedule + exams + class/student events. */
export function buildFullStudentTimetable({
  schedule = [],
  exams = [],
  studentEvents = [],
  workspaceEvents = [],
}) {
  const slots = [];

  for (const [index, s] of (schedule ?? []).entries()) {
    const sessionType = normalizeSessionType(s.courseType);
    const startTime = String(s.startTime ?? "08:00").slice(0, 5);
    const endTime = String(s.endTime ?? "09:30").slice(0, 5);
    if (!String(s.subject ?? s.title ?? "").trim()) continue;
    slots.push(
      slotBase({
        id: `schedule-${normalizeScheduleDay(s.day)}-${index}-${startTime}`,
        source: "administration",
        day: normalizeScheduleDay(s.day),
        startTime,
        endTime,
        subject: s.subject,
        title: s.title ?? s.subject,
        professorName: s.professorName ?? s.professor ?? "",
        room: s.room,
        sessionType,
        description: s.description,
        recurring: true,
      })
    );
  }

  for (const exam of exams) {
    if (exam.status === "cancelled") continue;
    const d = new Date(exam.scheduledAt);
    const end = new Date(d.getTime() + (exam.durationMinutes ?? 120) * 60000);
    const sessionType = exam.examType === "quiz" ? "quiz" : "exam";
    slots.push(
      slotBase({
        id: `exam-${exam.id ?? exam._id}`,
        source: "professor",
        day: JS_DAY_TO_KEY[d.getDay()],
        startTime: formatTimeFromDate(d),
        endTime: formatTimeFromDate(end),
        subject: exam.subject,
        title: exam.title,
        professorName: exam.teacherName,
        room: exam.room,
        sessionType,
        occursOn: exam.scheduledAt,
        recurring: false,
        meta: {
          examId: exam.id ?? String(exam._id),
          ...(exam.teacherUserId
            ? { teacherUserId: String(exam.teacherUserId) }
            : {}),
        },
      })
    );
  }

  const mapCalendarEvent = (ev, source) => {
    const start = new Date(ev.startAt);
    const end = new Date(ev.endAt);
    const hint = `${ev.title ?? ""} ${ev.course ?? ""} ${ev.description ?? ""}`;
    const sessionType = normalizeSessionType(ev.course ?? null, ev.eventType, hint);
    slots.push(
      slotBase({
        id: `${source}-event-${ev._id ?? ev.id}`,
        source,
        day: JS_DAY_TO_KEY[start.getDay()],
        startTime: formatTimeFromDate(start),
        endTime: formatTimeFromDate(end),
        subject: ev.course || ev.title,
        title: ev.title,
        professorName: ev.teacherName ?? "",
        room: ev.room,
        sessionType,
        occursOn: ev.startAt,
        description: ev.description,
        recurring: false,
        meta: { eventId: String(ev._id ?? ev.id) },
      })
    );
  };

  for (const ev of studentEvents) mapCalendarEvent(ev, "calendar");
  for (const ev of workspaceEvents) mapCalendarEvent(ev, "administration");

  slots.sort((a, b) => {
    const dayDiff = DAY_KEYS.indexOf(a.day) - DAY_KEYS.indexOf(b.day);
    if (dayDiff !== 0) return dayDiff;
    return parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime);
  });

  return slots;
}

/** @deprecated use buildFullStudentTimetable */
export function buildTimetableFromSchedule(schedule = [], exams = []) {
  return buildFullStudentTimetable({ schedule, exams });
}

export function getUpcomingTimetableSessions(slots, fromDate = new Date(), limit = 12) {
  const now = fromDate.getTime();
  const todayKey = todayDayKey(fromDate);

  const candidates = slots
    .map((s) => {
      let at;
      if (s.occursOn) {
        at = new Date(s.occursOn).getTime();
        if (Number.isNaN(at)) return null;
      } else if (s.recurring && normalizeScheduleDay(s.day, s.occursOn) === todayKey) {
        if (!s.startTime) return null;
        const minutes = parseTimeMinutes(s.startTime);
        const d = new Date(fromDate);
        d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
        at = d.getTime();
      } else if (s.recurring) {
        return null;
      } else {
        return null;
      }
      return at >= now - 30 * 60000 ? { ...s, sortAt: at } : null;
    })
    .filter(Boolean);

  return candidates
    .sort((a, b) => a.sortAt - b.sortAt)
    .slice(0, limit)
    .map(({ sortAt, ...rest }) => rest);
}

/** Fan-out workspace calendar events to each student's agenda. */
export async function fanOutWorkspaceEventToStudents({ tenantId, workspaceId, workspaceEvent }) {
  const students = await listWorkspaceStudents(tenantId, workspaceId);
  if (!students.length) return [];

  const eventId = workspaceEvent._id;
  const ops = students.map((s) =>
    StudentEvent.findOneAndUpdate(
      {
        tenantId,
        workspaceId,
        studentId: s.userId,
        workspaceEventId: eventId,
      },
      {
        $set: {
          title: workspaceEvent.title,
          course: workspaceEvent.course ?? "",
          eventType: workspaceEvent.eventType,
          priority: workspaceEvent.priority ?? "medium",
          startAt: workspaceEvent.startAt,
          endAt: workspaceEvent.endAt,
          room: workspaceEvent.room ?? "",
          description: workspaceEvent.description ?? "",
        },
        $setOnInsert: {
          tenantId,
          workspaceId,
          studentId: s.userId,
          workspaceEventId: eventId,
        },
      },
      { upsert: true, new: true }
    )
  );
  return Promise.all(ops);
}

export function getTodayTimetableSlots(timetable, date = new Date()) {
  const key = todayDayKey(date);
  return timetable.filter(
    (s) => normalizeScheduleDay(s.day, s.occursOn) === key,
  );
}

/** Fan-out class-level exam to per-student EducationExam records. */
export async function fanOutClassExamToStudents({
  tenantId,
  workspaceId,
  classExam,
  teacherName,
}) {
  const students = await listWorkspaceStudents(tenantId, workspaceId);
  if (!students.length) return [];

  const classExamId = classExam._id ?? classExam.id;
  const ops = students.map((s) =>
    EducationExam.findOneAndUpdate(
      {
        tenantId,
        workspaceId,
        studentId: s.userId,
        classExamId,
      },
      {
        $set: {
          subject: classExam.subject,
          title: classExam.title,
          examType: classExam.examType ?? "midterm",
          teacherName: teacherName ?? classExam.teacherName ?? "",
          scheduledAt: classExam.scheduledAt,
          durationMinutes: classExam.durationMinutes ?? 120,
          room: classExam.room ?? "",
          status:
            classExam.status === "cancelled"
              ? "cancelled"
              : classExam.status === "completed"
                ? "completed"
                : "upcoming",
        },
        $setOnInsert: {
          tenantId,
          workspaceId,
          studentId: s.userId,
          classExamId,
        },
      },
      { upsert: true, new: true }
    )
  );

  return Promise.all(ops);
}

/**
 * Backfill student-facing documents when a student is enrolled AFTER items exist.
 * This makes newly added students immediately see existing exams/assignments/documents/events.
 * Idempotent via upserts / existence checks.
 */
export async function backfillStudentEducationOnEnrollment({
  tenantId,
  workspaceId,
  studentId,
}) {
  if (!tenantId || !workspaceId || !studentId) return;

  const scope = {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    workspaceId: new mongoose.Types.ObjectId(workspaceId),
    studentId: new mongoose.Types.ObjectId(studentId),
  };

  const now = new Date();
  const weekAhead = new Date(now.getTime() + 21 * 86400000);

  const [classAssignments, classExams, classDocs, workspaceEvents] = await Promise.all([
    ClassAssignment.find({ tenantId: scope.tenantId, workspaceId: scope.workspaceId })
      .sort({ createdAt: -1 })
      .lean(),
    ClassExam.find({ tenantId: scope.tenantId, workspaceId: scope.workspaceId })
      .sort({ scheduledAt: -1 })
      .lean(),
    EducationDocument.find({
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      classDocumentId: { $ne: null },
    })
      .sort({ createdAt: -1 })
      .lean(),
    WorkspaceEvent.find({
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      startAt: { $lte: weekAhead },
      endAt: { $gte: now },
    })
      .sort({ startAt: 1 })
      .limit(200)
      .lean(),
  ]);

  // Assignments: create missing EducationAssignment rows for this student.
  await Promise.all(
    classAssignments.map((a) =>
      EducationAssignment.findOneAndUpdate(
        {
          ...scope,
          classAssignmentId: a._id,
        },
        {
          $set: {
            title: a.title,
            course: a.course,
            teacherName: a.teacherName ?? "",
            description: a.description ?? "",
            deadline: a.deadline,
            submissionRequired: a.submissionRequired !== false,
            status: "pending",
            attachments: a.attachments ?? [],
          },
          $setOnInsert: {
            ...scope,
            classAssignmentId: a._id,
          },
        },
        { upsert: true, new: true }
      )
    )
  );

  // Exams: create missing EducationExam rows for this student.
  await Promise.all(
    classExams.map((ex) =>
      EducationExam.findOneAndUpdate(
        {
          ...scope,
          classExamId: ex._id,
        },
        {
          $set: {
            subject: ex.subject,
            title: ex.title,
            examType: ex.examType ?? "midterm",
            teacherName: ex.teacherName ?? ex.teacherName ?? "",
            scheduledAt: ex.scheduledAt,
            durationMinutes: ex.durationMinutes ?? 120,
            room: ex.room ?? "",
            status:
              ex.status === "cancelled"
                ? "cancelled"
                : ex.status === "completed"
                  ? "completed"
                  : "upcoming",
          },
          $setOnInsert: {
            ...scope,
            classExamId: ex._id,
          },
        },
        { upsert: true, new: true }
      )
    )
  );

  // Documents: copy one representative per classDocumentId if missing for this student.
  const byClassDoc = new Map();
  for (const d of classDocs) {
    const key = d.classDocumentId ? String(d.classDocumentId) : null;
    if (!key) continue;
    if (!byClassDoc.has(key)) byClassDoc.set(key, d);
  }

  await Promise.all(
    [...byClassDoc.entries()].map(async ([classDocumentId, rep]) => {
      const exists = await EducationDocument.exists({
        ...scope,
        classDocumentId: rep.classDocumentId,
      });
      if (exists) return;

      await EducationDocument.create({
        ...scope,
        classDocumentId: rep.classDocumentId,
        title: rep.title,
        fileName: rep.fileName,
        fileType: rep.fileType,
        description: rep.description ?? "",
        course: rep.course ?? "General",
        category: rep.category,
        kind: rep.kind ?? "resource",
        mimeType: rep.mimeType,
        dataUrl: rep.dataUrl ?? rep.url ?? null,
        url: rep.url ?? rep.dataUrl ?? null,
        size: rep.size ?? null,
        uploadedBy: rep.uploadedBy ?? "Teacher",
        uploadedByRole: rep.uploadedByRole ?? "teacher",
      });
    })
  );

  // Workspace events: ensure a StudentEvent exists (shown in calendar) for this student.
  await Promise.all(
    workspaceEvents.map((ev) =>
      StudentEvent.findOneAndUpdate(
        {
          ...scope,
          workspaceEventId: ev._id,
        },
        {
          $set: {
            title: ev.title,
            course: ev.course ?? "",
            eventType: ev.eventType,
            priority: ev.priority ?? "medium",
            startAt: ev.startAt,
            endAt: ev.endAt,
            room: ev.room ?? "",
            description: ev.description ?? "",
          },
          $setOnInsert: {
            ...scope,
            workspaceEventId: ev._id,
          },
        },
        { upsert: true, new: true }
      )
    )
  );
}

export async function removeFanOutClassExam(tenantId, workspaceId, classExamId) {
  await EducationExam.deleteMany({
    tenantId,
    workspaceId,
    classExamId,
  });
}

async function listWorkspaceProfessors(tenantId, workspaceId) {
  const accesses = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    workspaceRole: { $in: ["teacher", "manager"] },
  })
    .select("userId workspaceRole teachingCourses")
    .lean();

  if (!accesses.length) return [];

  const users = await User.find({ _id: { $in: accesses.map((a) => a.userId) } })
    .select("name email")
    .lean();

  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));

  return accesses.map((a) => ({
    id: String(a.userId),
    name: byId[String(a.userId)]?.name ?? "Staff",
    email: byId[String(a.userId)]?.email,
    role: a.workspaceRole,
    courses: a.teachingCourses ?? [],
  }));
}

async function listStudentAnnouncements(tenantId, workspaceId, _classWorkspaceId, studentId) {
  const { listAnnouncementsForViewer } = await import("../utils/announcementAudience.js");
  const rows = await listAnnouncementsForViewer({
    tenantId,
    anchorWorkspaceId: workspaceId,
    userId: studentId,
    workspaceRole: "student",
    studentId,
    limit: 30,
  });
  return rows.map(withId);
}

function visibleGradeFilter(scope) {
  return {
    ...scope,
    $or: [{ visibleToStudent: true }, { visibleToStudent: { $exists: false } }],
  };
}

/** Full student hub payload used by GET /student/hub */
export async function buildStudentHub(scope) {
  const now = new Date();
  const gradeFilter = visibleGradeFilter(scope);

  const classCtx = await resolveStudentClassWorkspace(scope.tenantId, scope.workspaceId);

  const classWsId = classCtx?.classWorkspaceId ?? scope.workspaceId;
  const timetableWorkspaceIds = await resolveTimetableWorkspaceObjectIds(
    scope.tenantId,
    scope.workspaceId,
    classWsId,
  );

  /** Calendar overlap window: show past & future academic items on the weekly grid (not only ``endAt >= now``). */
  const calendarWindowStart = new Date(now.getTime() - 400 * 86400000);
  const calendarWindowEnd = new Date(now.getTime() + 400 * 86400000);
  const examHorizonStart = new Date(now.getTime() - 14 * 86400000);
  const examHorizonEnd = new Date(now.getTime() + 120 * 86400000);

  const [
    assignments,
    exams,
    grades,
    notifications,
    events,
    records,
    documentCenter,
    announcements,
    parentLinks,
    professors,
    classExams,
    workspaceEvents,
  ] = await Promise.all([
    EducationAssignment.find(scope).sort({ deadline: 1 }).lean(),
    EducationExam.find({
      tenantId: scope.tenantId,
      studentId: scope.studentId,
      workspaceId: { $in: timetableWorkspaceIds },
    })
      .sort({ scheduledAt: 1 })
      .lean(),
    EducationGrade.find(gradeFilter).sort({ publishedAt: -1 }).lean(),
    (async () => {
      const { resolveEducationHubWorkspaceIds } = await import("./educationSyncService.js");
      const hubIds = await resolveEducationHubWorkspaceIds(scope.tenantId, scope.workspaceId);
      return StudentNotification.find({
        tenantId: scope.tenantId,
        studentId: scope.studentId,
        workspaceId: { $in: hubIds },
      })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
    })(),
    StudentEvent.find({
      tenantId: scope.tenantId,
      studentId: scope.studentId,
      workspaceId: { $in: timetableWorkspaceIds },
    })
      .sort({ startAt: 1 })
      .limit(200)
      .lean(),
    AttendanceRecord.find(scope).sort({ date: -1 }).limit(120).lean(),
    buildStudentDocumentCenter(scope),
    listStudentAnnouncements(
      scope.tenantId,
      scope.workspaceId,
      classCtx?.classWorkspaceId,
      scope.studentId
    ),
    ParentStudentRelation.find({
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      studentUserId: scope.studentId,
    }).lean(),
    listWorkspaceProfessors(scope.tenantId, scope.workspaceId),
    ClassExam.find({
      tenantId: scope.tenantId,
      workspaceId: { $in: timetableWorkspaceIds },
      scheduledAt: { $gte: examHorizonStart, $lte: examHorizonEnd },
      status: { $ne: "cancelled" },
    })
      .sort({ scheduledAt: 1 })
      .limit(120)
      .lean(),
    WorkspaceEvent.find({
      tenantId: scope.tenantId,
      workspaceId: { $in: timetableWorkspaceIds },
      startAt: { $lte: calendarWindowEnd },
      endAt: { $gte: calendarWindowStart },
    })
      .sort({ startAt: 1 })
      .limit(240)
      .lean(),
  ]);

  const schedule = classCtx?.workspace?.schedule ?? [];
  const examsForTimetable = mergeEducationAndClassExamsForTimetable(exams, classExams);
  const workspaceEventsForGrid = workspaceEventsDedupedAgainstStudentMirror(workspaceEvents, events);
  const timetableSlots = buildFullStudentTimetable({
    schedule,
    exams: examsForTimetable.map(withId),
    studentEvents: events,
    workspaceEvents: workspaceEventsForGrid,
  });
  const todayClasses = getTodayTimetableSlots(timetableSlots, now);
  const upcomingSessions = getUpcomingTimetableSessions(timetableSlots, now, 15);

  const pendingAssignments = assignments.filter(
    (a) => a.status === "pending" || a.status === "submitted"
  ).length;
  const summary = computeGradeSummary(grades);
  const present = records.filter((r) => r.status === "present" || r.status === "excused").length;
  const total = records.length;
  const attendanceRate = total ? Math.round((present / total) * 1000) / 10 : null;
  const unreadNotifications = notifications.filter((n) => !n.readAt).length;

  const byCourse = {};
  for (const r of records) {
    if (!byCourse[r.course]) byCourse[r.course] = { course: r.course, present: 0, total: 0 };
    byCourse[r.course].total += 1;
    if (r.status === "present" || r.status === "excused") byCourse[r.course].present += 1;
  }

  const upcomingExams = exams.filter(
    (e) => e.status === "upcoming" && e.scheduledAt >= now
  );
  const completedExams = exams.filter(
    (e) => e.status === "completed" || (e.scheduledAt < now && e.status !== "cancelled")
  );

  const parentIds = parentLinks.map((l) => l.parentUserId);
  const parents = parentIds.length
    ? await User.find({ _id: { $in: parentIds } }).select("name email").lean()
    : [];

  const recentGrades = grades.slice(0, 6).map(withId);
  const timetableChanges = notifications
    .filter((n) => n.type === "timetable" || n.linkView === "calendar")
    .slice(0, 5)
    .map(withId);

  return {
    meta: {
      classWorkspaceId: classCtx?.classWorkspaceId ? String(classCtx.classWorkspaceId) : null,
      className: classCtx?.className ?? null,
      hasOfficialTimetable: schedule.length > 0,
      sessionTypes: Object.keys(SESSION_TYPE_COLORS),
      dataSource:
        assignments.length > 0 ||
        exams.length > 0 ||
        schedule.length > 0 ||
        announcements.length > 0 ||
        documentCenter.documents.length > 0
          ? "live"
          : "empty",
    },
    stats: {
      pendingAssignments,
      upcomingExams: upcomingExams.length,
      weightedAverage: summary.weightedAverage,
      gpa: summary.gpa,
      attendanceRate,
      unreadNotifications,
    },
    timetable: {
      className: classCtx?.className ?? "Your class",
      slots: timetableSlots,
      recurringCount: timetableSlots.filter((s) => s.recurring).length,
      todayClasses,
      upcomingSessions,
      upcomingChanges: timetableChanges,
      legend: Object.entries(SESSION_TYPE_COLORS).map(([key, color]) => ({
        sessionType: key,
        label: SESSION_TYPE_LABELS[key],
        color,
      })),
    },
    announcements: announcements.map((a) => ({
      id: a.id,
      title: a.title,
      content: a.content,
      pinned: a.pinned,
      createdAt: a.createdAt,
      authorRole: "administration",
    })),
    professors,
    family: {
      parents: parents.map((p) => ({
        id: String(p._id),
        name: p.name,
        email: p.email,
      })),
      parentCount: parents.length,
    },
    assignments: assignments.map(withId),
    exams: exams.map(withId),
    upcomingExams: upcomingExams.slice(0, 5).map(withId),
    completedExams: completedExams.slice(0, 10).map(withId),
    grades: grades.map(withId),
    gradeSummary: summary,
    recentGrades,
    events: events.map(withId),
    attendance: {
      records: records.map(withId),
      summary: {
        rate: attendanceRate ?? 0,
        total,
        present,
        absences: records.filter((r) => r.status === "absent").length,
        late: records.filter((r) => r.status === "late").length,
        excused: records.filter((r) => r.status === "excused").length,
      },
      byCourse: Object.values(byCourse).map((c) => ({
        ...c,
        rate: c.total ? Math.round((c.present / c.total) * 1000) / 10 : 0,
      })),
    },
    documents: documentCenter.documents,
    documentCenter,
    notifications: notifications.map(withId),
    upcomingEvents: events.filter((e) => e.startAt >= now).slice(0, 8).map(withId),
    recentAssignments: assignments.slice(0, 5).map(withId),
    classExamsPreview: classExams.map(withId),
  };
}

export async function getStudentTimetable(scope) {
  const now = new Date();
  const classCtx = await resolveStudentClassWorkspace(scope.tenantId, scope.workspaceId);
  const classWsId = classCtx?.classWorkspaceId ?? scope.workspaceId;
  const timetableWorkspaceIds = await resolveTimetableWorkspaceObjectIds(
    scope.tenantId,
    scope.workspaceId,
    classWsId,
  );
  const calendarWindowStart = new Date(now.getTime() - 400 * 86400000);
  const calendarWindowEnd = new Date(now.getTime() + 400 * 86400000);
  const examHorizonStart = new Date(now.getTime() - 14 * 86400000);
  const examHorizonEnd = new Date(now.getTime() + 120 * 86400000);

  const [exams, events, workspaceEvents, classExams] = await Promise.all([
    EducationExam.find({
      tenantId: scope.tenantId,
      studentId: scope.studentId,
      workspaceId: { $in: timetableWorkspaceIds },
    })
      .sort({ scheduledAt: 1 })
      .lean(),
    StudentEvent.find({
      tenantId: scope.tenantId,
      studentId: scope.studentId,
      workspaceId: { $in: timetableWorkspaceIds },
    })
      .sort({ startAt: 1 })
      .limit(200)
      .lean(),
    WorkspaceEvent.find({
      tenantId: scope.tenantId,
      workspaceId: { $in: timetableWorkspaceIds },
      startAt: { $lte: calendarWindowEnd },
      endAt: { $gte: calendarWindowStart },
    })
      .sort({ startAt: 1 })
      .limit(240)
      .lean(),
    ClassExam.find({
      tenantId: scope.tenantId,
      workspaceId: { $in: timetableWorkspaceIds },
      scheduledAt: { $gte: examHorizonStart, $lte: examHorizonEnd },
      status: { $ne: "cancelled" },
    })
      .sort({ scheduledAt: 1 })
      .limit(120)
      .lean(),
  ]);

  const schedule = classCtx?.workspace?.schedule ?? [];
  const examsMerged = mergeEducationAndClassExamsForTimetable(exams, classExams);
  const workspaceEventsForGrid = workspaceEventsDedupedAgainstStudentMirror(workspaceEvents, events);
  const slots = buildFullStudentTimetable({
    schedule,
    exams: examsMerged.map(withId),
    studentEvents: events,
    workspaceEvents: workspaceEventsForGrid,
  });

  return {
    className: classCtx?.className ?? "Your class",
    classWorkspaceId: classCtx?.classWorkspaceId ? String(classCtx.classWorkspaceId) : null,
    hasOfficialTimetable: schedule.length > 0,
    slots,
    todayClasses: getTodayTimetableSlots(slots, now),
    upcomingSessions: getUpcomingTimetableSessions(slots, now, 15),
    legend: Object.entries(SESSION_TYPE_COLORS).map(([key, color]) => ({
      sessionType: key,
      label: SESSION_TYPE_LABELS[key],
      color,
    })),
  };
}
