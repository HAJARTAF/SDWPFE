import { addDays, format, startOfDay, startOfWeek } from "date-fns";
import type { StudentTimetableSlot } from "@/lib/api";

const DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export type AttendanceSessionInstance = StudentTimetableSlot & {
  occurrenceDate: Date;
  instanceKey: string;
};

type AttendanceRecordLike = {
  sessionId?: string;
  date: string;
  course?: string;
  subject?: string;
  sessionTitle?: string;
  startTime?: string;
  endTime?: string;
};

function dayIndex(day: string) {
  const i = DAY_ORDER.indexOf(day as (typeof DAY_ORDER)[number]);
  return i >= 0 ? i : 0;
}

export function sessionDateKey(d: Date) {
  return format(startOfDay(d), "yyyy-MM-dd");
}

function placeholderSlot(rec: AttendanceRecordLike): StudentTimetableSlot {
  return {
    id: rec.sessionId ?? `record-${sessionDateKey(new Date(rec.date))}`,
    source: "attendance",
    day: "mon",
    startTime: rec.startTime?.slice(0, 5) ?? "",
    endTime: rec.endTime?.slice(0, 5) ?? "",
    subject: rec.subject ?? rec.course ?? "Session",
    title: rec.sessionTitle ?? rec.subject ?? rec.course,
    occursOn: rec.date,
    recurring: false,
  };
}

/** Expand weekly timetable slots into dated session instances for attendance marking. */
export function expandAttendanceSessions(
  slots: StudentTimetableSlot[],
  records: AttendanceRecordLike[],
  opts?: { weeksBack?: number; weeksForward?: number },
): AttendanceSessionInstance[] {
  const weeksBack = opts?.weeksBack ?? 6;
  const weeksForward = opts?.weeksForward ?? 2;
  const now = new Date();
  const thisWeekStart = startOfWeek(now, { weekStartsOn: 1 });
  const rangeStart = addDays(thisWeekStart, -weeksBack * 7);
  const rangeEnd = addDays(thisWeekStart, weeksForward * 7 + 6);

  const seen = new Set<string>();
  const instances: AttendanceSessionInstance[] = [];

  const push = (slot: StudentTimetableSlot, occurrenceDate: Date) => {
    const day = startOfDay(occurrenceDate);
    const key = `${slot.id}::${sessionDateKey(day)}`;
    if (seen.has(key)) return;
    seen.add(key);
    instances.push({
      ...slot,
      occurrenceDate: day,
      instanceKey: key,
      occursOn: day.toISOString(),
    });
  };

  for (const rec of records) {
    if (!rec.sessionId) continue;
    const date = startOfDay(new Date(rec.date));
    if (Number.isNaN(date.getTime())) continue;
    const slot = slots.find((s) => s.id === rec.sessionId) ?? placeholderSlot(rec);
    push(slot, date);
  }

  for (const slot of slots) {
    if (!slot.id || !slot.subject || !slot.startTime || !slot.endTime) continue;

    if (slot.occursOn || slot.scheduledAt) {
      const date = startOfDay(new Date(slot.occursOn || slot.scheduledAt!));
      if (!Number.isNaN(date.getTime())) push(slot, date);
      continue;
    }

    let weekCursor = startOfWeek(rangeStart, { weekStartsOn: 1 });
    while (weekCursor <= rangeEnd) {
      const date = addDays(weekCursor, dayIndex(slot.day));
      if (date >= rangeStart && date <= rangeEnd) {
        push(slot, date);
      }
      weekCursor = addDays(weekCursor, 7);
    }
  }

  return instances.sort((a, b) => b.occurrenceDate.getTime() - a.occurrenceDate.getTime());
}

export function countMarkedForSession(
  records: AttendanceRecordLike[],
  sessionId: string,
  occurrenceDate: Date,
) {
  const dk = sessionDateKey(occurrenceDate);
  return records.filter((r) => r.sessionId === sessionId && sessionDateKey(new Date(r.date)) === dk)
    .length;
}
