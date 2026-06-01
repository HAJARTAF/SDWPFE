import { StudentTimetable } from "./StudentTimetable";

/** Weekly timetable (administration + professors) + exams & calendar events — primary schedule view for students. */
export function StudentCalendar({
  workspaceId,
  sector = "education",
}: {
  workspaceId?: string;
  sector?: string;
}) {
  return <StudentTimetable workspaceId={workspaceId} sector={sector} />;
}
