import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Plus } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { api } from "@/lib/api";
import type { TeacherSubmissionRow } from "@/lib/api";
import { CourseSelect } from "./CourseSelect";

export function TeacherAssignments({ workspaceId }: { workspaceId?: string }) {
  const { hub, teachingCourses, canManageAllCourses, isLoading, isOffline, refresh } =
    useTeacherEducation(workspaceId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rows, setRows] = useState<TeacherSubmissionRow[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const defaultCourse = teachingCourses[0] ?? "";
  const [form, setForm] = useState({
    title: "",
    course: defaultCourse,
    description: "",
    deadline: "",
    submissionRequired: true,
  });

  useEffect(() => {
    if (!form.course || !teachingCourses.includes(form.course)) {
      setForm((f) => ({ ...f, course: defaultCourse }));
    }
  }, [defaultCourse, teachingCourses, form.course]);
  const [editing, setEditing] = useState<
    Record<string, { grade: string; maxGrade: string; comment: string }>
  >({});

  const assignments = hub.classAssignments.length ? hub.classAssignments : hub.pendingAssignments;
  const analytics = hub.assignmentAnalytics;

  async function openSubmissions(classAssignmentId: string) {
    setSelectedId(classAssignmentId);
    if (!workspaceId || isOffline) {
      setRows([]);
      return;
    }
    setLoadingSubs(true);
    try {
      const res = await api.teacherEducation.assignmentSubmissions(workspaceId, classAssignmentId);
      setRows(res.rows);
      const draft: typeof editing = {};
      for (const r of res.rows) {
        draft[r.assignmentId] = {
          grade: r.grade ?? "",
          maxGrade: r.maxGrade ?? "20",
          comment: r.teacherComment ?? "",
        };
      }
      setEditing(draft);
    } finally {
      setLoadingSubs(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaveError(null);
    if (!workspaceId) {
      setSaveError("Missing workspace id — refresh the page and try again.");
      return;
    }
    if (isOffline) {
      setSaveError("You appear to be offline. Reconnect and try again.");
      return;
    }
    setSaving(true);
    try {
      await api.teacherEducation.createAssignment(workspaceId, {
        title: form.title,
        course: form.course,
        description: form.description,
        deadline: new Date(form.deadline).toISOString(),
        submissionRequired: form.submissionRequired,
      });
      setShowForm(false);
      setForm({
        title: "",
        course: defaultCourse,
        description: "",
        deadline: "",
        submissionRequired: true,
      });
      await refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to publish assignment.");
    } finally {
      setSaving(false);
    }
  }

  async function saveGrade(assignmentId: string) {
    if (!workspaceId || isOffline) return;
    const d = editing[assignmentId];
    if (!d) return;
    await api.teacherEducation.gradeSubmission(workspaceId, assignmentId, {
      grade: d.grade,
      maxGrade: d.maxGrade,
      teacherComment: d.comment,
      status: d.grade ? "graded" : undefined,
    });
    if (selectedId) await openSubmissions(selectedId);
    await refresh();
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading assignments…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Assignments</h1>
          <p className="text-sm text-muted-foreground">
            Your courses: {teachingCourses.join(", ")} — create and grade only for these classes
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)} disabled={isOffline}>
          <Plus className="mr-2 h-4 w-4" />
          New assignment
        </Button>
      </div>

      {showForm && (
        <Panel title="Create assignment" subtitle="Distributed to all students in this workspace">
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleCreate}>
            <Input
              placeholder="Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
            <CourseSelect
              courses={teachingCourses}
              value={form.course}
              onChange={(course) => setForm({ ...form, course })}
              disabled={isOffline}
              allowFreeText={canManageAllCourses}
            />
            <Input
              type="datetime-local"
              className="sm:col-span-2"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              required
            />
            <textarea
              className="sm:col-span-2 min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={form.submissionRequired}
                onChange={(e) => setForm({ ...form, submissionRequired: e.target.checked })}
              />
              Submission required
            </label>
            <Button type="submit" disabled={saving} className="sm:col-span-2">
              {saving ? "Creating…" : "Publish to class"}
            </Button>
            {saveError ? (
              <p className="sm:col-span-2 text-sm text-destructive">{saveError}</p>
            ) : null}
          </form>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Class assignments">
          <ul className="space-y-3">
            {assignments.map((a) => {
              const stat = analytics.find((x) => x.classAssignmentId === a.id);
              return (
                <li
                  key={a.id}
                  className={`cursor-pointer rounded-lg border p-4 hover:bg-muted/40 ${selectedId === a.id ? "border-[var(--sector-primary)]" : "border-border/60"}`}
                  onClick={() => openSubmissions(a.id)}
                >
                  <div className="flex justify-between gap-2">
                    <div>
                      <p className="font-medium">{a.title}</p>
                      <p className="text-xs text-muted-foreground">{a.course}</p>
                    </div>
                    <Badge variant="outline">{format(new Date(a.deadline), "MMM d")}</Badge>
                  </div>
                  {stat && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {stat.submitted}/{stat.total} submitted
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title="Per-student submissions">
          {!selectedId ? (
            <p className="text-sm text-muted-foreground">Select an assignment.</p>
          ) : loadingSubs ? (
            <p className="animate-pulse text-sm">Loading…</p>
          ) : (
            <div className="space-y-4 max-h-[520px] overflow-y-auto">
              {rows.map((r) => (
                <div key={r.studentId} className="rounded-lg border border-border/60 p-3">
                  <div className="flex justify-between">
                    <p className="font-medium">{r.studentName}</p>
                    <Badge variant="outline" className="capitalize">
                      {r.late ? "late" : r.status}
                    </Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <Input
                      placeholder="Grade"
                      value={editing[r.assignmentId]?.grade ?? ""}
                      onChange={(e) =>
                        setEditing((p) => ({
                          ...p,
                          [r.assignmentId]: {
                            grade: e.target.value,
                            maxGrade: p[r.assignmentId]?.maxGrade ?? "20",
                            comment: p[r.assignmentId]?.comment ?? "",
                          },
                        }))
                      }
                    />
                    <Input
                      placeholder="/20"
                      value={editing[r.assignmentId]?.maxGrade ?? "20"}
                      onChange={(e) =>
                        setEditing((p) => ({
                          ...p,
                          [r.assignmentId]: {
                            maxGrade: e.target.value,
                            grade: p[r.assignmentId]?.grade ?? "",
                            comment: p[r.assignmentId]?.comment ?? "",
                          },
                        }))
                      }
                    />
                    <Button
                      size="sm"
                      onClick={() => saveGrade(r.assignmentId)}
                      disabled={isOffline}
                    >
                      Save
                    </Button>
                  </div>
                  <Input
                    className="mt-2"
                    placeholder="Comment"
                    value={editing[r.assignmentId]?.comment ?? ""}
                    onChange={(e) =>
                      setEditing((p) => ({
                        ...p,
                        [r.assignmentId]: {
                          comment: e.target.value,
                          grade: p[r.assignmentId]?.grade ?? "",
                          maxGrade: p[r.assignmentId]?.maxGrade ?? "20",
                        },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
