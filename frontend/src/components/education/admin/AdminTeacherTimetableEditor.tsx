import { useCallback, useEffect, useState } from "react";
import { FileDown, Save, Trash2 } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type ScheduleSlot } from "@/lib/api";
import { useAdminEducation } from "@/modules/education/admin/useAdminEducation";
import { exportTimetablePdf } from "@/modules/education/admin/exportTimetablePdf";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const TYPES = [
  "cours",
  "td",
  "tp",
  "exercise",
  "quiz",
  "exam",
  "oral",
  "workshop",
  "meeting",
  "event",
] as const;

export function AdminTeacherTimetableEditor({ workspaceId }: { workspaceId?: string }) {
  const { isOffline, isLoading } = useAdminEducation(workspaceId);
  const [teachers, setTeachers] = useState<
    Array<{ userId: string; name: string; teachingCourses?: string[] }>
  >([]);
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [teacherName, setTeacherName] = useState("");
  const [courses, setCourses] = useState<string[]>([]);
  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!workspaceId || isOffline) {
      setTeachers([]);
      return;
    }
    void api.adminEducation.teachers(workspaceId).then((res) => {
      setTeachers(
        res.teachers.map((t) => ({
          userId: t.userId,
          name: t.name,
          teachingCourses: t.teachingCourses,
        })),
      );
    });
  }, [workspaceId, isOffline]);

  const load = useCallback(async () => {
    if (!workspaceId || !teacherId || isOffline) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    try {
      const res = await api.adminEducation.teacherTimetable(workspaceId, teacherId);
      setTeacherName(res.teacherName);
      setCourses(res.teachingCourses ?? []);
      setSlots(res.schedule ?? []);
    } finally {
      setLoadingSlots(false);
    }
  }, [workspaceId, teacherId, isOffline]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!workspaceId || !teacherId || isOffline) return;
    setSaving(true);
    try {
      await api.adminEducation.updateTeacherTimetable(workspaceId, teacherId, slots);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function removeSlot(slot: ScheduleSlot, index: number) {
    if (!workspaceId || isOffline || slot.groupId == null || slot.sourceIndex == null) return;
    const key = `${slot.groupId}-${slot.sourceIndex}`;
    setDeletingKey(key);
    try {
      const res = await api.adminEducation.timetable(workspaceId, slot.groupId);
      const next = res.schedule.filter((_, i) => i !== slot.sourceIndex);
      await api.adminEducation.updateSchedule(workspaceId, slot.groupId, next);
      setSlots((prev) => prev.filter((_, i) => i !== index));
    } finally {
      setDeletingKey(null);
    }
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading professors…</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[220px] flex-col gap-1 text-sm">
          <span className="font-medium">Professor</span>
          <select
            className="h-9 rounded-md border border-input bg-background px-2"
            value={teacherId ?? ""}
            onChange={(e) => setTeacherId(e.target.value || null)}
          >
            <option value="">Select professor…</option>
            {teachers.map((t) => (
              <option key={t.userId} value={t.userId}>
                {t.name}
                {t.teachingCourses?.length ? ` · ${t.teachingCourses.join(", ")}` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!teacherId ? (
        <p className="text-sm text-muted-foreground">
          Choose a professor to view their teaching timetable. Sessions are added automatically from
          class timetables when you assign them as professor on each session.
        </p>
      ) : loadingSlots ? (
        <p className="text-sm text-muted-foreground">Loading professor schedule…</p>
      ) : (
        <Panel
          title={teacherName || "Professor timetable"}
          subtitle={
            courses.length
              ? `Assigned courses: ${courses.join(", ")} · synced from class timetables`
              : "Sessions appear when this professor is set on class timetable rows"
          }
        >
          <div className="mb-4 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void save()}
              disabled={isOffline || saving || slots.length === 0}
            >
              <Save className="mr-1 h-4 w-4" /> {saving ? "Saving…" : "Save changes"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isOffline || !slots.some((s) => s.subject?.trim())}
              onClick={() =>
                exportTimetablePdf(teacherName || "Professor", slots, { variant: "professor" })
              }
            >
              <FileDown className="mr-1 h-4 w-4" /> Export PDF
            </Button>
          </div>

          {slots.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No sessions yet. Open <strong>Class timetables</strong>, add sessions for this
              professor&apos;s classes, and save — they will appear here automatically.
            </p>
          ) : (
            <div className="space-y-3">
              {slots.map((slot, i) => {
                const deleteKey =
                  slot.groupId != null && slot.sourceIndex != null
                    ? `${slot.groupId}-${slot.sourceIndex}`
                    : String(i);
                return (
                  <div
                    key={deleteKey}
                    className="grid gap-2 rounded-lg border border-border/60 p-3 sm:grid-cols-2 lg:grid-cols-5"
                  >
                    <div className="flex flex-col justify-center gap-0.5 text-sm lg:col-span-5 lg:flex-row lg:items-center lg:gap-2">
                      <span className="font-medium text-foreground">
                        {slot.groupName || slot.className || "Class"}
                      </span>
                      <span className="hidden text-muted-foreground lg:inline">·</span>
                      <span className="text-xs text-muted-foreground">From class timetable</span>
                    </div>
                    <select
                      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      value={slot.day}
                      onChange={(e) =>
                        setSlots((p) =>
                          p.map((s, j) => (j === i ? { ...s, day: e.target.value } : s)),
                        )
                      }
                    >
                      {DAYS.map((d) => (
                        <option key={d} value={d}>
                          {d.toUpperCase()}
                        </option>
                      ))}
                    </select>
                    <select
                      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      value={slot.courseType ?? "cours"}
                      onChange={(e) =>
                        setSlots((p) =>
                          p.map((s, j) => (j === i ? { ...s, courseType: e.target.value } : s)),
                        )
                      }
                    >
                      {TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <Input
                      placeholder="Subject / course"
                      value={slot.subject ?? ""}
                      onChange={(e) =>
                        setSlots((p) =>
                          p.map((s, j) => (j === i ? { ...s, subject: e.target.value } : s)),
                        )
                      }
                    />
                    <Input
                      placeholder="Room"
                      value={slot.room ?? ""}
                      onChange={(e) =>
                        setSlots((p) =>
                          p.map((s, j) => (j === i ? { ...s, room: e.target.value } : s)),
                        )
                      }
                    />
                    <Input
                      type="time"
                      value={slot.startTime ?? "08:00"}
                      onChange={(e) =>
                        setSlots((p) =>
                          p.map((s, j) => (j === i ? { ...s, startTime: e.target.value } : s)),
                        )
                      }
                    />
                    <Input
                      type="time"
                      value={slot.endTime ?? "09:30"}
                      onChange={(e) =>
                        setSlots((p) =>
                          p.map((s, j) => (j === i ? { ...s, endTime: e.target.value } : s)),
                        )
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="justify-self-end"
                      disabled={deletingKey === deleteKey || slot.groupId == null}
                      onClick={() => void removeSlot(slot, i)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {teachers.length === 0 ? (
            <p className="mt-4 text-sm text-amber-700">
              Add professors under <strong>Professors</strong> before viewing their timetables.
            </p>
          ) : null}
        </Panel>
      )}
    </div>
  );
}
