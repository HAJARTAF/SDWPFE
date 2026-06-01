import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { api, type AdminExamsReport } from "@/lib/api";

export function AdminExamsGrades({ workspaceId }: { workspaceId?: string }) {
  const [data, setData] = useState<AdminExamsReport | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    api.adminEducation
      .exams(workspaceId)
      .then(setData)
      .catch(() => setData(null));
  }, [workspaceId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Exams & grades</h1>
        <p className="text-sm text-muted-foreground">
          Grading progress, failing students, and top performers
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border p-4">
          <p className="text-sm text-muted-foreground">Exams</p>
          <p className="text-2xl font-semibold">{data?.exams.length ?? 0}</p>
        </div>
        <div className="rounded-xl border border-border p-4">
          <p className="text-sm text-muted-foreground">Grading in progress</p>
          <p className="text-2xl font-semibold">{data?.gradingProgress ?? 0}</p>
        </div>
        <div className="rounded-xl border border-border p-4">
          <p className="text-sm text-muted-foreground">At-risk (failing)</p>
          <p className="text-2xl font-semibold text-amber-600">{data?.failingStudents ?? 0}</p>
        </div>
      </div>
      <Panel title="Exam schedule" subtitle="All examinations">
        <ul className="divide-y divide-border">
          {(
            (data?.exams as Array<{
              id: string;
              title: string;
              subject: string;
              scheduledAt: string;
              status: string;
            }>) ?? []
          ).map((e) => (
            <li key={e.id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <p className="font-medium">{e.title}</p>
                <p className="text-xs text-muted-foreground">
                  {e.subject} · {format(new Date(e.scheduledAt), "PPp")}
                </p>
              </div>
              <Badge>{e.status}</Badge>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
