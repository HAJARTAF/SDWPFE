import type { StudentEducationGrade, StudentGradeSummary } from "./types";

/** Weighted average (%), GPA (4.0 scale), and per-subject breakdown. */
export function computeGradeSummary(grades: StudentEducationGrade[]): StudentGradeSummary {
  if (!grades.length) {
    return {
      weightedAverage: null,
      semesterAverage: null,
      yearlyAverage: null,
      gpa: null,
      bySubject: [],
    };
  }

  let weightedSum = 0;
  let coefSum = 0;
  const bySubject = new Map<
    string,
    { subject: string; total: number; coef: number; count: number }
  >();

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

export function gradePercent(grade: number, maxGrade: number): number {
  return Math.round((grade / maxGrade) * 1000) / 10;
}

export function formatGpa(gpa: number | null): string {
  if (gpa == null) return "—";
  return gpa.toFixed(2);
}

export function daysUntil(date: string | Date): number {
  const target = typeof date === "string" ? new Date(date) : date;
  const now = new Date();
  return Math.ceil((target.getTime() - now.getTime()) / 86400000);
}

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    pending: "To do",
    submitted: "Submitted",
    late: "Late",
    graded: "Graded",
    upcoming: "Upcoming",
    present: "Present",
    absent: "Absent",
    excused: "Excused",
  };
  return map[status] ?? status;
}

export function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "graded" || status === "present") return "default";
  if (status === "submitted" || status === "excused") return "secondary";
  if (status === "late" || status === "absent") return "destructive";
  return "outline";
}
