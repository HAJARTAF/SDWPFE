import { TeacherTimetable } from "./TeacherTimetable";

export function TeacherCalendar({ workspaceId }: { workspaceId?: string }) {
  return <TeacherTimetable workspaceId={workspaceId} />;
}
