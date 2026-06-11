import mongoose from "mongoose";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";
import { Workspace } from "../models/Workspace.js";
import { getDescendantWorkspaceIds } from "../services/educationAdminService.js";

/**
 * Students enrolled in this workspace or any child class/group under it.
 */
export async function listWorkspaceStudents(tenantId, workspaceId) {
  const ws = await Workspace.findOne({ _id: workspaceId, tenantId })
    .select("type")
    .lean();

  const scopeIds =
    ws?.type === "group" || ws?.type === "class"
      ? [workspaceId]
      : await getDescendantWorkspaceIds(workspaceId, tenantId);

  const oids = scopeIds.map((id) =>
    id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(id),
  );

  const rows = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId: { $in: oids },
    workspaceRole: "student",
  }).lean();
  if (!rows.length) return [];

  const seen = new Set();
  const unique = [];
  for (const r of rows) {
    const key = String(r.userId);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(r);
  }

  const users = await User.find({ _id: { $in: unique.map((r) => r.userId) } })
    .select("name email")
    .lean();
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));
  return unique.map((r) => ({
    userId: r.userId,
    workspaceId: r.workspaceId,
    name: byId[String(r.userId)]?.name ?? "Student",
    email: byId[String(r.userId)]?.email ?? "",
  }));
}

export function computeGradeSummary(grades) {
  if (!grades.length) {
    return { weightedAverage: null, semesterAverage: null, yearlyAverage: null, gpa: null, bySubject: [] };
  }
  let weightedSum = 0;
  let coefSum = 0;
  const bySubject = new Map();

  for (const g of grades) {
    const pct = (g.grade / g.maxGrade) * 100;
    const w = g.coefficient ?? 1;
    weightedSum += pct * w;
    coefSum += w;
    const sub = bySubject.get(g.subject) ?? { subject: g.subject, total: 0, coef: 0, count: 0 };
    sub.total += pct * w;
    sub.coef += w;
    sub.count += 1;
    bySubject.set(g.subject, sub);
  }

  const weightedAverage = coefSum ? Math.round((weightedSum / coefSum) * 10) / 10 : null;
  const gpa = weightedAverage != null ? Math.round((weightedAverage / 100) * 4 * 100) / 100 : null;

  return {
    weightedAverage,
    semesterAverage: weightedAverage,
    yearlyAverage: weightedAverage,
    gpa,
    bySubject: [...bySubject.values()].map((s) => ({
      subject: s.subject,
      average: Math.round((s.total / s.coef) * 10) / 10,
      count: s.count,
    })),
  };
}

export function computeExamGradeTable(exam, students, grades) {
  const byStudent = Object.fromEntries(
    grades
      .filter((g) => String(g.classExamId) === String(exam._id || exam.id))
      .map((g) => [String(g.studentId), g]),
  );
  return students.map((s) => {
    const g = byStudent[String(s.userId)];
    return {
      studentId: String(s.userId),
      studentName: s.name,
      grade: g?.grade ?? null,
      maxGrade: g?.maxGrade ?? exam.maxGrade,
      coefficient: g?.coefficient ?? exam.coefficient,
      comment: g?.comment ?? "",
      gradeId: g?._id ? String(g._id) : g?.id ?? null,
    };
  });
}

export function computeClassAnalytics(assignments, submissions, records, grades) {
  const totalSlots = assignments.length;
  const submitted = submissions.filter((s) => s.status === "submitted" || s.status === "graded").length;
  const submissionRate = totalSlots ? Math.round((submitted / Math.max(totalSlots, 1)) * 1000) / 10 : 0;

  const present = records.filter((r) => r.status === "present" || r.status === "excused").length;
  const attendanceRate = records.length ? Math.round((present / records.length) * 1000) / 10 : null;

  const pct = grades.filter((g) => g.maxGrade > 0).map((g) => (g.grade / g.maxGrade) * 100);
  const averageGrade = pct.length
    ? Math.round((pct.reduce((a, b) => a + b, 0) / pct.length) * 10) / 10
    : null;

  return { submissionRate, attendanceRate, averageGrade };
}

const COEFFICIENT_MIN = 0.1;
const COEFFICIENT_MAX = 999;

/**
 * Parse and validate an exam coefficient entered by department administration.
 * @param {unknown} raw
 * @param {{ required?: boolean }} [opts]
 * @returns {number}
 */
export function parseExamCoefficient(raw, opts = {}) {
  const { required = true } = opts;
  if (raw === undefined || raw === null || raw === "") {
    if (!required) return 1;
    throw new Error("coefficient is required — enter a value when scheduling the exam");
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    throw new Error("coefficient must be a number");
  }
  const rounded = Math.round(n * 100) / 100;
  if (rounded < COEFFICIENT_MIN || rounded > COEFFICIENT_MAX) {
    throw new Error(`coefficient must be between ${COEFFICIENT_MIN} and ${COEFFICIENT_MAX}`);
  }
  return rounded;
}
