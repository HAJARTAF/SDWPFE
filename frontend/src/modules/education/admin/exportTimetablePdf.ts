import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { ScheduleSlot } from "@/lib/api";
import { SESSION_LABELS, WEEK_DAYS } from "@/modules/education/student/timetableUtils";

const DAY_ORDER = WEEK_DAYS.map((d) => d.key);

function dayLabel(day: string) {
  return WEEK_DAYS.find((d) => d.key === day)?.label ?? day.toUpperCase();
}

function typeLabel(courseType?: string) {
  if (!courseType) return "—";
  return SESSION_LABELS[courseType] ?? courseType.toUpperCase();
}

function sanitizeFilename(name: string) {
  return (
    name
      .replace(/[^\w-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "timetable"
  );
}

function formatTimeRange(start?: string, end?: string) {
  const s = start?.trim() || "—";
  const e = end?.trim();
  return e ? `${s} – ${e}` : s;
}

export function exportTimetablePdf(
  groupName: string,
  slots: ScheduleSlot[],
  options?: { variant?: "class" | "professor" },
) {
  const variant = options?.variant ?? "class";
  const rows = slots
    .filter((s) => s.subject?.trim())
    .sort((a, b) => {
      const dayDiff = DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day);
      if (dayDiff !== 0) return dayDiff;
      return (a.startTime ?? "").localeCompare(b.startTime ?? "");
    });

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const title = groupName.trim() || "Class schedule";

  doc.setFontSize(18);
  doc.text(variant === "professor" ? "Professor timetable" : "Weekly timetable", 14, 16);
  doc.setFontSize(12);
  doc.text(title, 14, 24);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`Generated ${new Date().toLocaleString()}`, 14, 30);
  doc.setTextColor(0);

  if (rows.length === 0) {
    doc.setFontSize(11);
    doc.text("No sessions with a subject — add sessions and save before exporting.", 14, 42);
  } else {
    const head =
      variant === "professor"
        ? [["Class", "Day", "Time", "Type", "Subject", "Room"]]
        : [["Day", "Time", "Type", "Subject", "Professor", "Room"]];
    const body =
      variant === "professor"
        ? rows.map((slot) => [
            slot.groupName?.trim() || slot.className?.trim() || "—",
            dayLabel(slot.day),
            formatTimeRange(slot.startTime, slot.endTime),
            typeLabel(slot.courseType),
            slot.subject?.trim() ?? "—",
            slot.room?.trim() || "—",
          ])
        : rows.map((slot) => [
            dayLabel(slot.day),
            formatTimeRange(slot.startTime, slot.endTime),
            typeLabel(slot.courseType),
            slot.subject?.trim() ?? "—",
            slot.professorName?.trim() || "—",
            slot.room?.trim() || "—",
          ]);
    autoTable(doc, {
      startY: 36,
      head,
      body,
      styles: { fontSize: 9, cellPadding: 2.5 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 14, right: 14 },
    });
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`timetable-${sanitizeFilename(title)}-${dateStamp}.pdf`);
}
