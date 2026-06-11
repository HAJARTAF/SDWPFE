import type { SectorConfig } from "@/modules/sectors/types";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { MessagingSection } from "@/components/dashboard/messaging";
import { EducationCohortChat } from "@/components/education/shared/EducationCohortChat";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";

export function StudentMessages({
  config,
  workspaceId,
  workspaceContext,
}: {
  config: SectorConfig;
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
}) {
  const { hub, isOffline } = useStudentEducation(workspaceId);
  const cohortName =
    hub.timetable?.className?.trim() || hub.meta?.className?.trim() || "Class";

  return (
    <div className="space-y-4">
      <EducationCohortChat
        workspaceId={workspaceId}
        cohortName={cohortName}
        disabled={isOffline}
      />
      <MessagingSection
        config={config}
        workspaceId={workspaceId}
        workspaceContext={workspaceContext}
        excludeChannelKinds={["class"]}
      />
    </div>
  );
}
