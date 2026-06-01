import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import type { TeacherClassExam, TeacherExamGradeRow } from "@/modules/education/teacher/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ApiClientError } from "@/lib/api";

export function TeacherExamsGrades({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, isOffline, upsertExamGrades } = useTeacherEducation(workspaceId);
  const [selected, setSelected] = useState<TeacherClassExam | null>(hub.classExams[0] ?? null);
  const [draft, setDraft] = useState<Record<string, { grade: string; comment: string }>>({});
  const [saving, setSaving] = useState(false);

  const exams = hub.classExams;

  useEffect(() => {
    if (exams[0] && !selected) initDraft(exams[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams.length]);

  function initDraft(exam: TeacherClassExam) {
    const next: Record<string, { grade: string; comment: string }> = {};
    for (const row of exam.gradeTable) {
      next[row.studentId] = {
        grade: row.grade != null ? String(row.grade) : "",
        comment: row.comment ?? "",
      };
    }
    setDraft(next);
    setSelected(exam);
  }

  async function saveGrades() {
    if (!selected || !workspaceId) return;
    const entries = Object.entries(draft)
      .filter(([, v]) => v.grade !== "")
      .map(([studentId, v]) => ({
        studentId,
        grade: Number(v.grade),
        comment: v.comment,
      }));
    if (!entries.length) {
      toast.error("Enter at least one grade before submitting.");
      return;
    }
    const invalid = entries.filter((e) => Number.isNaN(e.grade));
    if (invalid.length) {
      toast.error("Each grade must be a valid number.");
      return;
    }
    setSaving(true);
    try {
      await upsertExamGrades(selected.id, entries, true);
      toast.success(`Submitted ${entries.length} grade(s) for administration validation.`);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not submit grades.";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading exams & grades…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Exams & grades</h1>
        <p className="text-sm text-muted-foreground">
          Submit grades for administration validation — students see grades only after approval.
        </p>
        {hub.gradeWorkflow && (
          <p className="mt-1 text-xs text-muted-foreground">
            Pending: {hub.gradeWorkflow.pending} · Approved: {hub.gradeWorkflow.approved} ·
            Rejected: {hub.gradeWorkflow.rejected}
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Panel title="Exams" subtitle={`${exams.length} for your course(s)`}>
          {exams.length === 0 ? (
            <p className="text-sm text-muted-foreground">No exams created yet.</p>
          ) : (
            <ul className="space-y-2">
              {exams.map((exam) => (
                <li key={exam.id}>
                  <button
                    type="button"
                    onClick={() => initDraft(exam)}
                    className={cn(
                      "w-full rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                      selected?.id === exam.id
                        ? "border-[var(--sector-primary)] bg-[var(--sector-glow)]"
                        : "border-border/60 hover:bg-muted/40",
                    )}
                  >
                    <p className="font-medium">{exam.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {exam.subject} · coef. {exam.coefficient}
                    </p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {format(new Date(exam.scheduledAt), "MMM d, yyyy")}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={selected?.title ?? "Grading table"}
          subtitle={selected ? `Max ${selected.maxGrade} · ${selected.examType}` : "Select an exam"}
          action={
            selected ? (
              <Button size="sm" disabled={saving || isOffline} onClick={saveGrades}>
                {saving ? "Saving…" : "Submit for validation"}
              </Button>
            ) : null
          }
        >
          {!selected ? (
            <p className="text-sm text-muted-foreground">
              Select an exam to open the grading table.
            </p>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap gap-2">
                <Badge variant="outline" className="capitalize">
                  {selected.status}
                </Badge>
                <Badge variant="secondary">Coef. {selected.coefficient}</Badge>
                {selected.room && <Badge variant="outline">{selected.room}</Badge>}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="pb-2 pr-4">Student</th>
                      <th className="pb-2 pr-4 w-24">Grade</th>
                      <th className="pb-2">Comment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.gradeTable.map((row: TeacherExamGradeRow) => (
                      <tr key={row.studentId} className="border-b border-border/50">
                        <td className="py-2 pr-4 font-medium">{row.studentName}</td>
                        <td className="py-2 pr-4">
                          <Input
                            type="number"
                            min={0}
                            max={selected.maxGrade}
                            className="h-8"
                            value={draft[row.studentId]?.grade ?? ""}
                            onChange={(e) =>
                              setDraft((d) => ({
                                ...d,
                                [row.studentId]: {
                                  ...d[row.studentId],
                                  grade: e.target.value,
                                  comment: d[row.studentId]?.comment ?? "",
                                },
                              }))
                            }
                          />
                        </td>
                        <td className="py-2">
                          <Input
                            className="h-8"
                            placeholder="Teacher comment"
                            value={draft[row.studentId]?.comment ?? ""}
                            onChange={(e) =>
                              setDraft((d) => ({
                                ...d,
                                [row.studentId]: {
                                  grade: d[row.studentId]?.grade ?? "",
                                  comment: e.target.value,
                                },
                              }))
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {hub.gradeSummary.weightedAverage != null && (
                <p className="mt-4 text-xs text-muted-foreground">
                  Class weighted average: <strong>{hub.gradeSummary.weightedAverage}%</strong>
                  {hub.gradeSummary.gpa != null && (
                    <>
                      {" "}
                      · GPA <strong>{hub.gradeSummary.gpa.toFixed(2)}</strong>
                    </>
                  )}
                </p>
              )}
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
