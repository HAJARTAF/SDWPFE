import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useParentEducation } from "@/modules/education/parent/useParentEducation";
import { ParentPageHeader } from "./ParentPageHeader";

export function ParentAnnouncements({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, selectChild, selectedStudentId } = useParentEducation(workspaceId);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading announcements…</p>;
  }

  return (
    <div className="space-y-6">
      <ParentPageHeader
        title="Announcements"
        subtitle="School updates, reminders, and class notices"
        children={hub.children}
        selectedId={selectedStudentId}
        onSelectChild={selectChild}
      />
      <Panel title="All announcements">
        {hub.announcements.length === 0 ? (
          <p className="text-sm text-muted-foreground">No announcements.</p>
        ) : (
          <ul className="space-y-4">
            {hub.announcements.map((a) => (
              <li key={a.id} className="rounded-lg border border-border/60 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{a.title}</h3>
                  {a.pinned && <Badge>Pinned</Badge>}
                </div>
                <p className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap">
                  {a.content}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {format(new Date(a.createdAt), "MMM d, yyyy · h:mm a")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
