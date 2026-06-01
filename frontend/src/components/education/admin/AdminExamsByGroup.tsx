import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateEducationHubs } from "@/modules/education/educationSync";
import { format } from "date-fns";
import { Plus, Trash2 } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api, type AdminExamGroupBlock } from "@/lib/api";

export function AdminExamsByGroup({ workspaceId }: { workspaceId?: string }) {
  const queryClient = useQueryClient();
  const [groups, setGroups] = useState<AdminExamGroupBlock[]>([]);
  const [teachers, setTeachers] = useState<Array<{ userId: string; name: string; workspaceIds?: string[] }>>(
    [],
  );
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    groupId: "",
    teacherUserId: "",
    title: "",
    subject: "",
    scheduledAt: "",
    examType: "midterm",
    room: "",
  });

  function reload() {
    if (!workspaceId) return;
    api.adminEducation
      .examsGrouped(workspaceId)
      .then((r) => setGroups(r.groups))
      .catch(() => setGroups([]));
  }

  useEffect(() => {
    reload();
    if (!workspaceId) return;
    api.adminEducation
      .teachers(workspaceId)
      .then((r) =>
        setTeachers(
          (r.teachers ?? []).map((t) => ({
            userId: t.userId,
            name: t.name,
            workspaceIds: t.workspaceIds,
          })),
        ),
      )
      .catch(() => setTeachers([]));
  }, [workspaceId]);

  const eligibleTeachers = form.groupId
    ? teachers.filter((t) => (t.workspaceIds ?? []).includes(form.groupId))
    : [];

  async function createExam(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId) return;
    await api.adminEducation.createExam(workspaceId, {
      groupId: form.groupId,
      teacherUserId: form.teacherUserId || undefined,
      title: form.title,
      subject: form.subject,
      scheduledAt: new Date(form.scheduledAt).toISOString(),
      examType: form.examType,
      room: form.room,
    });
    setShowForm(false);
    reload();
    await invalidateEducationHubs(queryClient, workspaceId);
  }

  async function removeExam(examId: string) {
    if (!workspaceId || !confirm("Delete this exam?")) return;
    await api.adminEducation.deleteExam(workspaceId, examId);
    reload();
    await invalidateEducationHubs(queryClient, workspaceId);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Exams by class</h1>
          <p className="text-sm text-muted-foreground">
            Each group has its own exam schedule — managed by department
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          <Plus className="mr-2 h-4 w-4" /> Schedule exam
        </Button>
      </div>

      {showForm && (
        <Panel title="New exam" subtitle="Assign to a class/group">
          <form className="grid gap-3 sm:grid-cols-2 max-w-2xl" onSubmit={createExam}>
            <select
              className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:col-span-2"
              value={form.groupId}
              onChange={(e) =>
                setForm({ ...form, groupId: e.target.value, teacherUserId: "" })
              }
              required
            >
              <option value="">Select class</option>
              {groups.map((g) => (
                <option key={g.groupId} value={g.groupId}>
                  {g.groupName}
                </option>
              ))}
            </select>
            <select
              className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:col-span-2"
              value={form.teacherUserId}
              onChange={(e) => setForm({ ...form, teacherUserId: e.target.value })}
              disabled={!form.groupId}
              required
            >
              <option value="">
                {form.groupId ? "Select teacher responsible" : "Select class first"}
              </option>
              {eligibleTeachers.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.name}
                </option>
              ))}
            </select>
            <Input
              placeholder="Exam title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
            <Input
              placeholder="Subject / course"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              required
            />
            <Input
              type="datetime-local"
              value={form.scheduledAt}
              onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
              required
            />
            <Input
              placeholder="Room"
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
            />
            <Button type="submit" className="sm:col-span-2">
              Create exam
            </Button>
          </form>
        </Panel>
      )}

      {groups.map((block) => (
        <Panel
          key={block.groupId}
          title={block.groupName}
          subtitle={`${block.exams.length} exam(s)`}
        >
          {block.exams.length === 0 ? (
            <p className="text-sm text-muted-foreground">No exams for this class yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {block.exams.map((exam) => (
                <li key={exam.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-medium">{exam.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {exam.subject}
                      {(exam as { teacherName?: string }).teacherName
                        ? ` · ${(exam as { teacherName?: string }).teacherName}`
                        : ""}
                      {" · "}
                      {format(new Date(exam.scheduledAt), "PPp")}
                      {exam.room ? ` · ${exam.room}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>{exam.status}</Badge>
                    <Button variant="ghost" size="icon" onClick={() => void removeExam(exam.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ))}
    </div>
  );
}
