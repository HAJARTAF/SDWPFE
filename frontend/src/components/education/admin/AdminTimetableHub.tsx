import { useState } from "react";
import { AdminTimetableEditor } from "./AdminTimetableEditor";
import { AdminTeacherTimetableEditor } from "./AdminTeacherTimetableEditor";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Tab = "classes" | "professors";

export function AdminTimetableHub({
  workspaceId,
  sector,
  initialGroupId,
}: {
  workspaceId?: string;
  sector: string;
  initialGroupId?: string;
}) {
  const [tab, setTab] = useState<Tab>("classes");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Timetable management</h1>
        <p className="text-sm text-muted-foreground">
          Class timetables are the official schedule for students. Professor timetables are built
          automatically from those class rows where each teacher is assigned — view, edit, or export
          them here.
        </p>
      </div>

      <div className="flex gap-1 rounded-lg border border-border p-1 w-fit">
        {(
          [
            ["classes", "Class timetables (students)"],
            ["professors", "Professor timetables"],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? "default" : "ghost"}
            className={cn(tab === key && "shadow-sm")}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "classes" ? (
        <AdminTimetableEditor
          workspaceId={workspaceId}
          sector={sector}
          initialGroupId={initialGroupId}
        />
      ) : (
        <AdminTeacherTimetableEditor workspaceId={workspaceId} />
      )}
    </div>
  );
}
