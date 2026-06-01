import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, format, startOfWeek } from "date-fns";
import { Clock, MapPin, User } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import type { StudentTimetableSlot } from "@/lib/api";
import {
  buildSlotsByDay,
  computeGridRange,
  earliestSlotScrollTop,
  generateTimeLabels,
  SESSION_LABELS,
  slotGridStyle,
  SLOT_HEIGHT_PX,
  todayDayKey,
  WEEK_DAYS,
} from "@/modules/education/student/timetableUtils";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { TeacherEducationBanner } from "./TeacherEducationBanner";

function SessionBlock({
  slot,
  gridStart,
  onSelect,
}: {
  slot: StudentTimetableSlot;
  gridStart: number;
  onSelect: (s: StudentTimetableSlot) => void;
}) {
  const style = slotGridStyle(slot, gridStart);
  const type = slot.sessionType ?? slot.courseType ?? "cours";
  return (
    <button
      type="button"
      onClick={() => onSelect(slot)}
      className="absolute left-0.5 right-0.5 overflow-hidden rounded-md border border-border/50 bg-card/95 p-1.5 text-left text-[10px] shadow-sm transition-all hover:z-10 hover:shadow-md"
      style={{
        top: style.top,
        height: style.height,
        borderLeftWidth: 3,
        borderLeftColor: style.borderLeftColor,
      }}
    >
      <p className="truncate font-semibold">{slot.title ?? slot.subject}</p>
      {slot.className ? (
        <p className="truncate text-[9px] text-muted-foreground">Group: {slot.className}</p>
      ) : null}
      <p className="truncate text-muted-foreground">
        {slot.startTime}–{slot.endTime}
      </p>
      <Badge variant="secondary" className="mt-0.5 h-4 px-1 text-[8px]">
        {slot.sessionTypeLabel ?? SESSION_LABELS[type]}
      </Badge>
    </button>
  );
}

export function TeacherTimetable({ workspaceId }: { workspaceId?: string }) {
  const { user } = useAuth();
  const { hub, isLoading, isOffline, isEmpty, teachingCourses, canManageAllCourses } =
    useTeacherEducation(workspaceId);
  const [view, setView] = useState<"week" | "day">("week");
  const [selected, setSelected] = useState<StudentTimetableSlot | null>(null);
  const [weekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));

  const timetable = hub.timetable;
  const slots = useMemo(() => {
    const primary = timetable?.slots ?? [];
    if (primary.length) return primary;
    const fallback = [
      ...(timetable?.todayClasses ?? []),
      ...(timetable?.upcomingSessions ?? []),
      ...(hub.upcomingSessions ?? []),
    ];
    const seen = new Set<string>();
    return fallback.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [timetable, hub.upcomingSessions]);
  const gridScrollRef = useRef<HTMLDivElement>(null);
  const teacherLabel =
    timetable?.teacherDisplayName?.trim() || user?.name?.trim() || "You";
  const noCoursesAssigned = !canManageAllCourses && teachingCourses.length === 0;
  const todayKey = todayDayKey();
  const { gridStart, gridEnd } = useMemo(() => computeGridRange(slots), [slots]);
  const timeLabels = useMemo(() => generateTimeLabels(gridStart, gridEnd), [gridStart, gridEnd]);
  const gridHeight = ((gridEnd - gridStart) / 60) * SLOT_HEIGHT_PX;
  const slotsByDay = useMemo(() => buildSlotsByDay(slots, weekStart), [slots, weekStart]);

  useEffect(() => {
    if (view !== "week" || !gridScrollRef.current || slots.length === 0) return;
    gridScrollRef.current.scrollTop = earliestSlotScrollTop(slots, gridStart);
  }, [view, slots, gridStart]);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading timetable…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Teaching timetable</h1>
          <p className="text-sm text-muted-foreground">
            {canManageAllCourses
              ? `All teaching sessions in this workspace · ${timetable?.className ?? "Department"}`
              : teachingCourses.length
                ? `${teacherLabel}'s week · ${timetable?.className ?? "Department"} · Subjects: ${teachingCourses.join(", ")}`
                : "Full class timetable until the department head assigns your teaching courses"}
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-border p-1">
          {(["week", "day"] as const).map((v) => (
            <Button
              key={v}
              size="sm"
              variant={view === v ? "default" : "ghost"}
              onClick={() => setView(v)}
            >
              {v === "week" ? "Weekly" : "Today"}
            </Button>
          ))}
        </div>
      </div>

      {isOffline && <TeacherEducationBanner variant="offline" />}
      {noCoursesAssigned && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
          No teaching courses are assigned to you yet, so the full class timetable is shown. Ask the
          department head to set your courses under <strong>Teachers</strong> to filter sessions to
          your subjects.
        </p>
      )}
      {isEmpty && slots.length === 0 && !isOffline && !noCoursesAssigned && (
        <TeacherEducationBanner variant="empty" />
      )}

      {timetable?.legend && timetable.legend.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {timetable.legend.map((l) => (
            <span
              key={l.sessionType}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      )}

      {view === "week" ? (
        <div
          ref={gridScrollRef}
          className="max-h-[min(70vh,720px)] overflow-auto rounded-xl border border-border bg-card"
        >
          <div className="min-w-[900px]">
            <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b bg-muted/30">
              <div />
              {WEEK_DAYS.map((d) => (
                <div
                  key={d.key}
                  className={cn(
                    "border-l p-2 text-center text-xs font-semibold",
                    d.key === todayKey && "text-[var(--sector-primary)]",
                  )}
                >
                  {d.short}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[56px_repeat(7,1fr)]">
              <div className="relative border-r" style={{ height: gridHeight }}>
                {timeLabels.map((t) => (
                  <div
                    key={t}
                    className="absolute right-2 -translate-y-2 text-[10px] text-muted-foreground"
                    style={{
                      top: ((parseInt(t.split(":")[0], 10) * 60 - gridStart) / 60) * SLOT_HEIGHT_PX,
                    }}
                  >
                    {t}
                  </div>
                ))}
              </div>
              {WEEK_DAYS.map((d) => (
                <div key={d.key} className="relative border-l" style={{ height: gridHeight }}>
                  {timeLabels.map((_, i) => (
                    <div
                      key={i}
                      className="absolute left-0 right-0 border-t border-border/30"
                      style={{ top: i * SLOT_HEIGHT_PX }}
                    />
                  ))}
                  {slotsByDay[d.key]?.map((s) => (
                    <SessionBlock
                      key={s.id}
                      slot={s}
                      gridStart={gridStart}
                      onSelect={setSelected}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <Panel title={`Today · ${format(new Date(), "EEEE")}`}>
          {(timetable?.todayClasses ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No sessions today.</p>
          ) : (
            <ul className="space-y-2">
              {timetable!.todayClasses!.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    className="w-full rounded-lg border p-3 text-left hover:bg-muted/50"
                    style={{ borderLeftWidth: 4, borderLeftColor: s.color }}
                    onClick={() => setSelected(s)}
                  >
                    <p className="font-medium">{s.title ?? s.subject}</p>
                    {s.className ? (
                      <p className="text-xs text-muted-foreground">Group: {s.className}</p>
                    ) : null}
                    <p className="text-sm text-muted-foreground">
                      {s.startTime}–{s.endTime} · {s.room}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <Panel title="Upcoming classes" subtitle="Next sessions in your schedule">
        {(timetable?.upcomingSessions ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No upcoming sessions.</p>
        ) : (
          <ul className="space-y-2">
            {timetable!.upcomingSessions!.map((s) => (
              <li key={`${s.id}-up`}>
                <button
                  type="button"
                  className="flex w-full justify-between rounded-lg border p-3 text-left text-sm hover:bg-muted/40"
                  onClick={() => setSelected(s)}
                >
                  <span className="font-medium">{s.title ?? s.subject}</span>
                  <span className="text-muted-foreground">{s.startTime}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Sheet open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent>
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.title ?? selected.subject}</SheetTitle>
                <SheetDescription>
                  {selected.sessionTypeLabel ?? SESSION_LABELS[selected.sessionType ?? "cours"]}
                </SheetDescription>
              </SheetHeader>
              <div className="mt-4 space-y-3 text-sm">
                <p className="flex items-center gap-2">
                  <Clock className="h-4 w-4" /> {selected.startTime} – {selected.endTime}
                </p>
                {selected.professorName && (
                  <p className="flex items-center gap-2">
                    <User className="h-4 w-4" /> {selected.professorName}
                  </p>
                )}
                {selected.room && (
                  <p className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" /> {selected.room}
                  </p>
                )}
                {selected.className ? (
                  <p className="text-muted-foreground">Student group: {selected.className}</p>
                ) : null}
                <Badge variant="outline">Source: {selected.source}</Badge>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
