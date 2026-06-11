import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useParentEducation } from "@/modules/education/parent/useParentEducation";
import { StudentTimetable } from "@/components/education/student/StudentTimetable";
import { ParentPageHeader } from "./ParentPageHeader";

export function ParentTimetable({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading: hubLoading, selectChild, selectedStudentId } = useParentEducation(
    workspaceId,
  );

  const timetableQuery = useQuery({
    queryKey: ["parent-timetable", workspaceId, selectedStudentId],
    queryFn: () => api.parentEducation.timetable(workspaceId!, selectedStudentId),
    enabled: Boolean(workspaceId && selectedStudentId),
    staleTime: 60_000,
  });

  const childName = hub.child?.name ?? "your child";

  return (
    <StudentTimetable
      workspaceId={workspaceId}
      timetableOverride={timetableQuery.data?.timetable}
      loadingOverride={hubLoading || timetableQuery.isLoading}
      isOfflineOverride={timetableQuery.isError}
      isEmptyOverride={!timetableQuery.isLoading && !timetableQuery.data?.timetable?.slots?.length}
      header={
        <ParentPageHeader
          title="Class timetable"
          subtitle={`Official weekly schedule for ${childName}`}
          children={hub.children}
          selectedId={selectedStudentId}
          onSelectChild={selectChild}
        />
      }
    />
  );
}
