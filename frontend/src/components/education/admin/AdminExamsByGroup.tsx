import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateEducationHubs } from "@/modules/education/educationSync";
import { format } from "date-fns";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { api, type AdminExamGroupBlock } from "@/lib/api";
import { notify } from "@/lib/feedback";

type ExamRow = AdminExamGroupBlock["exams"][number];

type ExamFormState = {
  groupId: string;
  teacherUserId: string;
  title: string;
  subject: string;
  scheduledAt: string;
  examType: string;
  room: string;
  coefficient: string;
};

const EMPTY_FORM: ExamFormState = {
  groupId: "",
  teacherUserId: "",
  title: "",
  subject: "",
  scheduledAt: "",
  examType: "midterm",
  room: "",
  coefficient: "",
};

function toDatetimeLocal(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function examToForm(exam: ExamRow, groupId: string): ExamFormState {
  return {
    groupId: exam.workspaceId ?? groupId,
    teacherUserId: exam.teacherUserId ?? "",
    title: exam.title,
    subject: exam.subject,
    scheduledAt: toDatetimeLocal(exam.scheduledAt),
    examType: exam.examType ?? "midterm",
    room: exam.room ?? "",
    coefficient: String(exam.coefficient ?? 1),
  };
}

export function AdminExamsByGroup({ workspaceId }: { workspaceId?: string }) {
  const queryClient = useQueryClient();
  const [groups, setGroups] = useState<AdminExamGroupBlock[]>([]);
  const [teachers, setTeachers] = useState<
    Array<{ userId: string; name: string; workspaceIds?: string[] }>
  >([]);
  const [showForm, setShowForm] = useState(false);
  const [coefBusy, setCoefBusy] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editExam, setEditExam] = useState<{ exam: ExamRow; groupId: string } | null>(null);
  const [form, setForm] = useState<ExamFormState>(EMPTY_FORM);
  const [editForm, setEditForm] = useState<ExamFormState>(EMPTY_FORM);

  const reload = useCallback(() => {
    if (!workspaceId) return;
    api.adminEducation
      .examsGrouped(workspaceId)
      .then((r) => setGroups(r.groups))
      .catch(() => setGroups([]));
  }, [workspaceId]);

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
  }, [workspaceId, reload]);

  const eligibleTeachers = form.groupId
    ? teachers.filter((t) => (t.workspaceIds ?? []).includes(form.groupId))
    : [];

  const editEligibleTeachers = editForm.groupId
    ? teachers.filter((t) => (t.workspaceIds ?? []).includes(editForm.groupId))
    : [];

  async function afterSave() {
    reload();
    await invalidateEducationHubs(queryClient, workspaceId);
  }

  async function createExam(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || !form.coefficient) return;
    setSaving(true);
    try {
      await api.adminEducation.createExam(workspaceId, {
        groupId: form.groupId,
        teacherUserId: form.teacherUserId || undefined,
        title: form.title,
        subject: form.subject,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        examType: form.examType,
        room: form.room,
        coefficient: Number(form.coefficient),
      });
      setShowForm(false);
      setForm(EMPTY_FORM);
      notify.success("Exam scheduled.", { id: "exam-create" });
      await afterSave();
    } catch (err) {
      notify.apiError(err, "Could not create exam.", { id: "exam-create-error" });
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || !editExam || !editForm.coefficient) return;
    setSaving(true);
    try {
      await api.adminEducation.updateExam(workspaceId, editExam.exam.id, {
        groupId: editForm.groupId,
        teacherUserId: editForm.teacherUserId || undefined,
        title: editForm.title,
        subject: editForm.subject,
        scheduledAt: new Date(editForm.scheduledAt).toISOString(),
        examType: editForm.examType,
        room: editForm.room,
        coefficient: Number(editForm.coefficient),
      });
      setEditExam(null);
      notify.success("Exam updated.", { id: "exam-update" });
      await afterSave();
    } catch (err) {
      notify.apiError(err, "Could not update exam.", { id: "exam-update-error" });
    } finally {
      setSaving(false);
    }
  }

  async function updateCoefficient(examId: string, coefficient: number) {
    if (!workspaceId) return;
    setCoefBusy(examId);
    try {
      await api.adminEducation.updateExam(workspaceId, examId, { coefficient });
      await afterSave();
    } catch (err) {
      notify.apiError(err, "Could not update coefficient.", { id: "exam-coef-error" });
    } finally {
      setCoefBusy(null);
    }
  }

  async function removeExam(examId: string) {
    if (!workspaceId || !confirm("Delete this exam?")) return;
    try {
      await api.adminEducation.deleteExam(workspaceId, examId);
      notify.success("Exam deleted.", { id: "exam-delete" });
      await afterSave();
    } catch (err) {
      notify.apiError(err, "Could not delete exam.", { id: "exam-delete-error" });
    }
  }

  function openEdit(exam: ExamRow, groupId: string) {
    setEditExam({ exam, groupId });
    setEditForm(examToForm(exam, groupId));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Exams by class</h1>
          <p className="text-sm text-muted-foreground">
            Schedule exams, edit details, and set the coefficient for each class
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          <Plus className="mr-2 h-4 w-4" /> Schedule exam
        </Button>
      </div>

      {showForm && (
        <Panel title="New exam" subtitle="Enter the coefficient (any value from 0.1 to 999)">
          <form className="grid gap-3 sm:grid-cols-2 max-w-2xl" onSubmit={createExam}>
            <select
              className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:col-span-2"
              value={form.groupId}
              onChange={(e) => setForm({ ...form, groupId: e.target.value, teacherUserId: "" })}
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
            <select
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={form.examType}
              onChange={(e) => setForm({ ...form, examType: e.target.value })}
            >
              <option value="midterm">Midterm</option>
              <option value="final">Final</option>
              <option value="quiz">Quiz</option>
              <option value="oral">Oral</option>
              <option value="practical">Practical</option>
            </select>
            <Input
              placeholder="Room"
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
            />
            <Input
              type="number"
              min={0.1}
              max={999}
              step={0.01}
              placeholder="Coefficient * (e.g. 2, 3.5)"
              className="sm:col-span-2"
              value={form.coefficient}
              onChange={(e) => setForm({ ...form, coefficient: e.target.value })}
              required
            />
            <Button type="submit" className="sm:col-span-2" disabled={saving || !form.coefficient}>
              {saving ? "Saving…" : "Create exam"}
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
                <li
                  key={exam.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{exam.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {exam.subject}
                      {exam.teacherName ? ` · ${exam.teacherName}` : ""}
                      {" · "}
                      {format(new Date(exam.scheduledAt), "PPp")}
                      {exam.room ? ` · ${exam.room}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      Coef.
                      <Input
                        type="number"
                        min={0.1}
                        max={999}
                        step={0.01}
                        className="h-8 w-24 text-sm font-medium"
                        defaultValue={exam.coefficient ?? 1}
                        key={`${exam.id}-${exam.coefficient ?? 1}`}
                        disabled={coefBusy === exam.id}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (!Number.isFinite(v) || v < 0.1) return;
                          if (v !== (exam.coefficient ?? 1)) {
                            void updateCoefficient(exam.id, v);
                          }
                        }}
                      />
                    </label>
                    <Badge>{exam.status}</Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Edit exam"
                      onClick={() => openEdit(exam, block.groupId)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Delete exam"
                      onClick={() => void removeExam(exam.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ))}

      <Sheet open={!!editExam} onOpenChange={(open) => !open && setEditExam(null)}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Edit exam</SheetTitle>
            <SheetDescription>
              Update title, subject, date, teacher, class, or coefficient. Students and teachers are
              notified after saving.
            </SheetDescription>
          </SheetHeader>
          {editExam ? (
            <form className="mt-6 space-y-4" onSubmit={saveEdit}>
              <label className="block text-sm">
                Class / group
                <select
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={editForm.groupId}
                  onChange={(e) =>
                    setEditForm({ ...editForm, groupId: e.target.value, teacherUserId: "" })
                  }
                  required
                >
                  {groups.map((g) => (
                    <option key={g.groupId} value={g.groupId}>
                      {g.groupName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                Teacher responsible
                <select
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={editForm.teacherUserId}
                  onChange={(e) => setEditForm({ ...editForm, teacherUserId: e.target.value })}
                  disabled={!editForm.groupId}
                >
                  <option value="">
                    {editForm.groupId ? "Select teacher (optional)" : "Select class first"}
                  </option>
                  {editForm.teacherUserId &&
                  !editEligibleTeachers.some((t) => t.userId === editForm.teacherUserId) ? (
                    <option value={editForm.teacherUserId}>
                      {editExam.exam.teacherName ?? "Current teacher"}
                    </option>
                  ) : null}
                  {editEligibleTeachers.map((t) => (
                    <option key={t.userId} value={t.userId}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                Title
                <Input
                  className="mt-1"
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  required
                />
              </label>
              <label className="block text-sm">
                Subject / course
                <Input
                  className="mt-1"
                  value={editForm.subject}
                  onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })}
                  required
                />
              </label>
              <label className="block text-sm">
                Date & time
                <Input
                  type="datetime-local"
                  className="mt-1"
                  value={editForm.scheduledAt}
                  onChange={(e) => setEditForm({ ...editForm, scheduledAt: e.target.value })}
                  required
                />
              </label>
              <label className="block text-sm">
                Type
                <select
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={editForm.examType}
                  onChange={(e) => setEditForm({ ...editForm, examType: e.target.value })}
                >
                  <option value="midterm">Midterm</option>
                  <option value="final">Final</option>
                  <option value="quiz">Quiz</option>
                  <option value="oral">Oral</option>
                  <option value="practical">Practical</option>
                </select>
              </label>
              <label className="block text-sm">
                Room
                <Input
                  className="mt-1"
                  placeholder="Room"
                  value={editForm.room}
                  onChange={(e) => setEditForm({ ...editForm, room: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                Coefficient
                <Input
                  type="number"
                  min={0.1}
                  max={999}
                  step={0.01}
                  className="mt-1"
                  value={editForm.coefficient}
                  onChange={(e) => setEditForm({ ...editForm, coefficient: e.target.value })}
                  required
                />
              </label>
              <SheetFooter>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save changes"}
                </Button>
              </SheetFooter>
            </form>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
