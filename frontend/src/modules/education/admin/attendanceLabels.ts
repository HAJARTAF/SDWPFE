export type AttendanceCell = {
  status?: string | null;
  displayStatus?: string | null;
  justified?: boolean;
  note?: string;
  course?: string;
};

export function attendanceStatusLabel(cell: AttendanceCell | null | undefined): string {
  if (!cell?.status) return "—";
  if (cell.displayStatus === "justified" || cell.status === "excused") return "Justified";
  if (cell.status === "present") return "Present";
  if (cell.status === "absent") return "Absent";
  if (cell.status === "late") return "Late";
  return cell.status;
}

export function attendanceStatusClass(status: string | null | undefined): string {
  if (!status) return "bg-muted text-muted-foreground";
  if (status === "present" || status === "excused") {
    return "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300";
  }
  if (status === "late") return "bg-amber-500/20 text-amber-800 dark:text-amber-300";
  return "bg-rose-500/20 text-rose-800 dark:text-rose-300";
}
