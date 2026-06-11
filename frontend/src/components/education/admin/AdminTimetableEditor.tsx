import { useCallback, useEffect, useState } from "react";
import { FileDown, Plus, Save, Trash2 } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type ScheduleSlot } from "@/lib/api";
import { AdminWorkspaceSelector, flattenClassOptions } from "./AdminWorkspaceSelector";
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

function emptySlot(): ScheduleSlot {
  return {
    day: "mon",
    startTime: "08:00",
    endTime: "09:30",
    subject: "",
    room: "",
    professorName: "",
    courseType: "cours",
  };
}

export function AdminTimetableEditor({
  workspaceId,
  sector,
  initialGroupId,
}: {
  workspaceId?: string;
  sector: string;
  initialGroupId?: string;
}) {
  const { hub, isOffline, isLoading, refresh } = useAdminEducation(workspaceId);
  const [groupId, setGroupId] = useState<string | null>(initialGroupId ?? null);
  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [groupName, setGroupName] = useState("");

  const load = useCallback(async () => {
    if (!workspaceId || !groupId || isOffline) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    try {
      const res = await api.adminEducation.timetable(workspaceId, groupId);
      setGroupName(res.groupName);
      setSlots(res.schedule.length ? res.schedule : [emptySlot()]);
    } finally {
      setLoadingSlots(false);
    }
  }, [workspaceId, groupId, isOffline]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!workspaceId || !groupId || isOffline) return;
    setSaving(true);
    try {
      await api.adminEducation.updateSchedule(
        workspaceId,
        groupId,
        slots.filter((s) => s.subject?.trim()),
      );
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Timetable management</h1>
        <p className="text-sm text-muted-foreground">
          Official weekly schedule per class — courses, TD, TP, exams, workshops. Students see the
          full class timetable; each teacher sees only sessions matching their assigned courses (set
          under Teachers).
        </p>
      </div>

      <AdminWorkspaceSelector
        hierarchy={hub.hierarchy}
        sector={sector}
        departmentWorkspaceId={workspaceId}
        selectedGroupId={groupId}
        onSelectGroup={setGroupId}
      />

      {!groupId ? (
        <p className="text-sm text-muted-foreground">Select a class to edit its timetable.</p>
      ) : loadingSlots ? (
        <p className="text-sm text-muted-foreground">Loading schedule…</p>
      ) : (
        <Panel title={groupName || "Class schedule"} subtitle="Department-owned weekly planner">
          <div className="mb-4 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setSlots((p) => [...p, emptySlot()])}
            >
              <Plus className="mr-1 h-4 w-4" /> Add session
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void save()}
              disabled={isOffline || saving}
            >
              <Save className="mr-1 h-4 w-4" /> {saving ? "Saving…" : "Save timetable"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isOffline || !slots.some((s) => s.subject?.trim())}
              onClick={() => exportTimetablePdf(groupName || "Class schedule", slots)}
            >
              <FileDown className="mr-1 h-4 w-4" /> Export PDF
            </Button>
          </div>
          <div className="space-y-3">
            {slots.map((slot, i) => (
              <div
                key={i}
                className="grid gap-2 rounded-lg border border-border/60 p-3 sm:grid-cols-2 lg:grid-cols-4"
              >
                <select
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={slot.day}
                  onChange={(e) =>
                    setSlots((p) => p.map((s, j) => (j === i ? { ...s, day: e.target.value } : s)))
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
                  placeholder="Subject"
                  value={slot.subject ?? ""}
                  onChange={(e) =>
                    setSlots((p) =>
                      p.map((s, j) => (j === i ? { ...s, subject: e.target.value } : s)),
                    )
                  }
                />
                <Input
                  placeholder="Professor"
                  value={slot.professorName ?? ""}
                  onChange={(e) =>
                    setSlots((p) =>
                      p.map((s, j) => (j === i ? { ...s, professorName: e.target.value } : s)),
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
                <Input
                  placeholder="Room"
                  value={slot.room ?? ""}
                  onChange={(e) =>
                    setSlots((p) => p.map((s, j) => (j === i ? { ...s, room: e.target.value } : s)))
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="justify-self-end"
                  onClick={() => setSlots((p) => p.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
          {flattenClassOptions(hub.hierarchy).length === 0 ? (
            <p className="mt-4 text-sm text-amber-700">
              Create grades and classes under <strong>Grades & groups</strong> first.
            </p>
          ) : null}
        </Panel>
      )}
    </div>
  );
}
