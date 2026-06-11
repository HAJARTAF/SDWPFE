const KIND_LABELS: Record<string, string> = {
  generic: "Notification",
  profile: "Employee profile",
  leave: "Leave request",
  payroll: "Payroll",
  document: "Document",
  recruitment: "Recruitment",
  request: "HR request",
  evaluation: "Performance evaluation",
  task: "Task",
  announcement: "Announcement",
  meeting: "Meeting",
};

export function formatNotificationKind(kind?: string): string {
  if (!kind) return "Notification";
  return KIND_LABELS[kind] ?? kind.replace(/_/g, " ");
}
