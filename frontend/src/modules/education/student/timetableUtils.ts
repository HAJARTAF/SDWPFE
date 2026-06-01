import type { StudentTimetableSlot } from "@/lib/api";

export const SESSION_COLORS: Record<string, string> = {
  cours: "#3b82f6",
  td: "#22c55e",
  tp: "#f97316",
  exercise: "#14b8a6",
  quiz: "#eab308",
  exam: "#ef4444",
  oral: "#a855f7",
  workshop: "#ec4899",
  meeting: "#64748b",
  event: "#6366f1",
};

export const SESSION_LABELS: Record<string, string> = {
  cours: "Course",
  td: "TD",
  tp: "TP",
  exercise: "Exercise",
  quiz: "Quiz",
  exam: "Exam",
  oral: "Oral",
  workshop: "Workshop",
  meeting: "Meeting",
  event: "Special event",
};

export const WEEK_DAYS = [
  { key: "mon", label: "Monday", short: "Mon" },
  { key: "tue", label: "Tuesday", short: "Tue" },
  { key: "wed", label: "Wednesday", short: "Wed" },
  { key: "thu", label: "Thursday", short: "Thu" },
  { key: "fri", label: "Friday", short: "Fri" },
  { key: "sat", label: "Saturday", short: "Sat" },
  { key: "sun", label: "Sunday", short: "Sun" },
];

export const GRID_START = 8 * 60;
export const GRID_END = 20 * 60;
export const SLOT_HEIGHT_PX = 52;

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

const DAY_ALIASES: Record<string, (typeof DAY_KEYS)[number]> = {
  mon: "mon",
  monday: "mon",
  lun: "mon",
  lundi: "mon",
  tue: "tue",
  tuesday: "tue",
  mar: "tue",
  mardi: "tue",
  wed: "wed",
  wednesday: "wed",
  mer: "wed",
  mercredi: "wed",
  thu: "thu",
  thursday: "thu",
  jeu: "thu",
  jeudi: "thu",
  fri: "fri",
  friday: "fri",
  ven: "fri",
  vendredi: "fri",
  sat: "sat",
  saturday: "sat",
  sam: "sat",
  samedi: "sat",
  sun: "sun",
  sunday: "sun",
  dim: "sun",
  dimanche: "sun",
};

export function parseMinutes(t: string) {
  const raw = String(t ?? "").trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return Number.NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function dayKeyFromDate(date: Date) {
  return DAY_KEYS[date.getDay()];
}

export function todayDayKey(date = new Date()) {
  return dayKeyFromDate(date);
}

/** Normalize schedule day keys from admin uploads (mon, Monday, lundi, …). */
export function normalizeDayKey(
  day?: string | null,
  occursOn?: string | null,
): (typeof DAY_KEYS)[number] | null {
  if (day != null && String(day).trim() !== "") {
    const alias = DAY_ALIASES[String(day).trim().toLowerCase()];
    if (alias) return alias;
    const numeric = Number(day);
    if (Number.isInteger(numeric) && numeric >= 0 && numeric <= 6) {
      return DAY_KEYS[numeric];
    }
    if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 7) {
      return DAY_KEYS[numeric % 7];
    }
  }
  if (occursOn) {
    const parsed = new Date(occursOn);
    if (!Number.isNaN(parsed.getTime())) return dayKeyFromDate(parsed);
  }
  return null;
}

export function slotGridStyle(
  slot: StudentTimetableSlot,
  gridStart: number = GRID_START,
) {
  const start = parseMinutes(slot.startTime);
  const end = parseMinutes(slot.endTime);
  const safeStart = Number.isNaN(start) ? gridStart : start;
  const safeEnd = Number.isNaN(end) ? safeStart + 60 : end;
  const top = ((safeStart - gridStart) / 60) * SLOT_HEIGHT_PX;
  const height = Math.max(((safeEnd - safeStart) / 60) * SLOT_HEIGHT_PX, 28);
  const type = slot.sessionType ?? slot.courseType ?? "cours";
  return {
    top: `${Math.max(0, top)}px`,
    height: `${height}px`,
    borderLeftColor: slot.color ?? SESSION_COLORS[type] ?? SESSION_COLORS.cours,
  };
}

export function generateTimeLabels(gridStart = GRID_START, gridEnd = GRID_END) {
  const labels: string[] = [];
  for (let m = gridStart; m <= gridEnd; m += 60) {
    const h = Math.floor(m / 60);
    labels.push(`${String(h).padStart(2, "0")}:00`);
  }
  return labels;
}

export function computeGridRange(
  slots: StudentTimetableSlot[],
  fallbackStart = GRID_START,
  fallbackEnd = GRID_END,
) {
  if (!slots.length) {
    return { gridStart: fallbackStart, gridEnd: fallbackEnd };
  }
  let min = fallbackStart;
  let max = fallbackEnd;
  for (const s of slots) {
    const start = parseMinutes(s.startTime);
    const end = parseMinutes(s.endTime);
    if (!Number.isNaN(start)) min = Math.min(min, start);
    if (!Number.isNaN(end)) max = Math.max(max, end);
  }
  const gridStart = Math.max(6 * 60, Math.floor(min / 60) * 60 - 60);
  const gridEnd = Math.min(22 * 60, Math.ceil(max / 60) * 60 + 60);
  return { gridStart, gridEnd: Math.max(gridEnd, gridStart + 120) };
}

export function buildSlotsByDay(slots: StudentTimetableSlot[], weekStart: Date) {
  const map: Record<string, StudentTimetableSlot[]> = {};
  for (const d of WEEK_DAYS) map[d.key] = [];
  for (const s of slots) {
    if (!isSlotInWeek(s, weekStart)) continue;
    const day = normalizeDayKey(s.day, s.occursOn);
    if (!day || !map[day]) continue;
    map[day].push(s);
  }
  for (const d of WEEK_DAYS) {
    map[d.key].sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime));
  }
  return map;
}

/** Scroll offset so the earliest visible session is near the top of the grid. */
export function earliestSlotScrollTop(
  slots: StudentTimetableSlot[],
  gridStart: number,
) {
  let earliest = Number.POSITIVE_INFINITY;
  for (const s of slots) {
    const start = parseMinutes(s.startTime);
    if (!Number.isNaN(start)) earliest = Math.min(earliest, start);
  }
  if (!Number.isFinite(earliest)) return 0;
  return Math.max(0, ((earliest - gridStart) / 60) * SLOT_HEIGHT_PX - SLOT_HEIGHT_PX);
}

function startOfLocalDayMs(dt: Date) {
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
}

/** Compare calendar days in local TZ so UTC-stored exams still land in the correct week. */
export function isSlotInWeek(slot: StudentTimetableSlot, weekStart: Date) {
  if (slot.recurring) return true;
  if (!slot.occursOn) return true;
  const slotDay = startOfLocalDayMs(new Date(slot.occursOn));
  const ws = startOfLocalDayMs(weekStart);
  const we = ws + 7 * 86400000;
  return slotDay >= ws && slotDay < we;
}
