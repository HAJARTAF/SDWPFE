import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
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
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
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
import { StudentEducationBanner } from "./StudentEducationBanner";

function SessionBlock({
  slot,
  gridStart,
  onSelect,
}: {
  slot: StudentTimetableSlot;
  gridStart: number;
  onSelect: (s: StudentTimetableSlot) => void;
}) {
  const type = slot.sessionType ?? slot.courseType ?? "cours";
  const style = slotGridStyle(slot, gridStart);
  return (
    <button
      type="button"
      onClick={() => onSelect(slot)}
      className={cn(
        "absolute left-0.5 right-0.5 overflow-hidden rounded-md border border-border/50 bg-card/95 p-1.5 text-left text-[10px]",
        "shadow-sm transition-all hover:z-10 hover:scale-[1.02] hover:shadow-md",
      )}
      style={{
        top: style.top,
        height: style.height,
        borderLeftWidth: 3,
        borderLeftColor: style.borderLeftColor,
      }}
    >
      <p className="truncate font-semibold leading-tight">{slot.title ?? slot.subject}</p>
      <p className="truncate text-muted-foreground">
        {slot.startTime}–{slot.endTime}
      </p>
      <Badge variant="secondary" className="mt-0.5 h-4 px-1 text-[8px]">
        {slot.sessionTypeLabel ?? SESSION_LABELS[type] ?? type}
      </Badge>
    </button>
  );
}

type TimetablePayload = NonNullable<
  import("@/lib/api").StudentEducationHub["timetable"]
>;

export function StudentTimetable({
  workspaceId,
  timetableOverride,
  loadingOverride,
  isOfflineOverride,
  isEmptyOverride,
  header,
}: {
  workspaceId?: string;
  sector?: string;
  timetableOverride?: TimetablePayload | null;
  loadingOverride?: boolean;
  isOfflineOverride?: boolean;
  isEmptyOverride?: boolean;
  header?: ReactNode;
}) {
  const student = useStudentEducation(workspaceId);
  const hub = student.hub;
  const isLoading = loadingOverride ?? student.isLoading;
  const isOffline = isOfflineOverride ?? student.isOffline;
  const isEmpty = isEmptyOverride ?? student.isEmpty;
  const timetable = timetableOverride ?? hub.timetable;
  const [view, setView] = useState<"week" | "day">("week");
  const [selected, setSelected] = useState<StudentTimetableSlot | null>(null);
  const [weekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));

  const slots = useMemo(() => {
    const primary = timetable?.slots ?? [];
    if (primary.length) return primary;
    const fallback = [
      ...(timetable?.todayClasses ?? []),
      ...(timetable?.upcomingSessions ?? []),
    ];
    const seen = new Set<string>();
    return fallback.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [timetable]);
  const todayClasses = timetable?.todayClasses ?? [];
  const upcomingSessions = timetable?.upcomingSessions ?? [];
  const legend = timetable?.legend ?? [];
  const className = timetable?.className ?? "Your class";
  const todayKey = todayDayKey();
  const gridScrollRef = useRef<HTMLDivElement>(null);

  const { gridStart, gridEnd } = useMemo(() => computeGridRange(slots), [slots]);
  const timeLabels = useMemo(() => generateTimeLabels(gridStart, gridEnd), [gridStart, gridEnd]);
  const gridHeight = ((gridEnd - gridStart) / 60) * SLOT_HEIGHT_PX;
  const slotsByDay = useMemo(() => buildSlotsByDay(slots, weekStart), [slots, weekStart]);
  const daySlots = view === "day" ? (slotsByDay[todayKey] ?? []) : [];

  useEffect(() => {
    if (view !== "week" || !gridScrollRef.current || slots.length === 0) return;
    gridScrollRef.current.scrollTop = earliestSlotScrollTop(slots, gridStart);
  }, [view, slots, gridStart]);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading timetable…</p>;
  }

  const viewToggle = (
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
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {header ?? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Emploi du temps</h1>
            <p className="text-sm text-muted-foreground">
              Full weekly academic schedule · {className}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Courses, TD, TP, exercises, quizzes, exams, orals, workshops & events — from
              administration, your professors, and department head
            </p>
          </div>
          {viewToggle}
        </div>
      )}
      {header ? (
        <div className="flex flex-wrap items-center justify-end gap-3">{viewToggle}</div>
      ) : null}

      {isOffline && <StudentEducationBanner variant="offline" />}
      {isEmpty && slots.length === 0 && !isOffline && <StudentEducationBanner variant="empty" />}

      {legend.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {legend.map((l) => (
            <span
              key={l.sessionType}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs"
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      )}

      {(timetable?.upcomingChanges?.length ?? 0) > 0 && (
        <Panel title="Timetable updates" subtitle="Recent changes from administration">
          <ul className="space-y-2">
            {timetable!.upcomingChanges!.map((n) => (
              <li key={n.id} className="text-sm">
                <span className="font-medium">{n.title}</span>
                {n.body ? <span className="text-muted-foreground"> — {n.body}</span> : null}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {view === "week" ? (
        <div
          ref={gridScrollRef}
          className="max-h-[min(70vh,720px)] overflow-auto rounded-xl border border-border bg-card"
        >
          <div className="min-w-[900px]">
            <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-border bg-muted/30">
              <div className="p-2" />
              {WEEK_DAYS.map((d) => (
                <div
                  key={d.key}
                  className={cn(
                    "border-l border-border p-2 text-center text-xs font-semibold",
                    d.key === todayKey && "text-[var(--sector-primary)]",
                  )}
                >
                  <div>{d.short}</div>
                  <div className="font-normal text-muted-foreground">
                    {format(
                      addDays(
                        weekStart,
                        WEEK_DAYS.findIndex((x) => x.key === d.key),
                      ),
                      "d MMM",
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[56px_repeat(7,1fr)]">
              <div className="relative border-r border-border" style={{ height: gridHeight }}>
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
                <div
                  key={d.key}
                  className="relative border-l border-border/60"
                  style={{ height: gridHeight }}
                >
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
        <Panel title={`Today · ${format(new Date(), "EEEE, MMMM d")}`}>
          {daySlots.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sessions scheduled for today.</p>
          ) : (
            <ul className="space-y-2">
              {daySlots.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    className="w-full rounded-lg border border-border/70 p-3 text-left transition-colors hover:bg-muted/50"
                    style={{
                      borderLeftWidth: 4,
                      borderLeftColor: s.color ?? "var(--sector-primary)",
                    }}
                    onClick={() => setSelected(s)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium">{s.title ?? s.subject}</p>
                      <Badge variant="outline">
                        {s.sessionTypeLabel ?? SESSION_LABELS[s.sessionType ?? "cours"]}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {s.startTime} – {s.endTime}
                      {s.room ? ` · ${s.room}` : ""}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <Panel title="Upcoming sessions" subtitle="Next classes, exams, and events">
        {upcomingSessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No upcoming sessions.</p>
        ) : (
          <ul className="space-y-2">
            {upcomingSessions.map((s) => (
              <li key={`${s.id}-up`}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-border/60 p-3 text-left hover:bg-muted/40"
                  onClick={() => setSelected(s)}
                >
                  <div>
                    <p className="text-sm font-medium">{s.title ?? s.subject}</p>
                    <p className="text-xs text-muted-foreground capitalize">
                      {s.sessionTypeLabel ?? s.sessionType} · {s.day}
                      {s.recurring
                        ? " (weekly)"
                        : s.occursOn
                          ? ` · ${format(new Date(s.occursOn), "MMM d")}`
                          : ""}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {s.startTime}–{s.endTime}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Sheet open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="sm:max-w-md">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.title ?? selected.subject}</SheetTitle>
                <SheetDescription>
                  {selected.sessionTypeLabel ?? SESSION_LABELS[selected.sessionType ?? "cours"]}
                  {selected.recurring
                    ? " · Every week"
                    : selected.occursOn
                      ? ` · ${format(new Date(selected.occursOn), "PPP")}`
                      : ""}
                </SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-4 text-sm">
                <p className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  {selected.startTime} – {selected.endTime}
                </p>
                {selected.professorName && (
                  <p className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    {selected.professorName}
                  </p>
                )}
                {selected.room && (
                  <p className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    {selected.room}
                  </p>
                )}
                {selected.description && (
                  <p className="rounded-lg bg-muted/50 p-3 text-muted-foreground">
                    {selected.description}
                  </p>
                )}
                <Badge variant="outline" className="capitalize">
                  Source: {selected.source}
                </Badge>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
