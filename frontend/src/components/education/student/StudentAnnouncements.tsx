import { format } from "date-fns";
import { Megaphone } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
import { StudentEducationBanner } from "./StudentEducationBanner";

export function StudentAnnouncements({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, isOffline, isEmpty } = useStudentEducation(workspaceId);
  const announcements = hub.announcements ?? [];

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading announcements…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Announcements</h1>
        <p className="text-sm text-muted-foreground">
          Official notices from administration and your professors
        </p>
      </div>

      {isOffline && <StudentEducationBanner variant="offline" />}
      {isEmpty && announcements.length === 0 && !isOffline && (
        <StudentEducationBanner variant="empty" />
      )}

      {announcements.length === 0 ? (
        <Panel>
          <p className="text-center text-sm text-muted-foreground">No announcements yet.</p>
        </Panel>
      ) : (
        <ul className="space-y-4">
          {announcements.map((a) => (
            <li
              key={a.id}
              className="rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
                >
                  <Megaphone className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-medium">{a.title}</h2>
                    {a.pinned && <Badge variant="secondary">Pinned</Badge>}
                    <Badge variant="outline" className="text-[10px]">
                      {a.authorRole === "administration" ? "Administration" : "School"}
                    </Badge>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                    {a.content}
                  </p>
                  {a.createdAt && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {format(new Date(a.createdAt), "PPp")}
                    </p>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
