import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { cn } from "@/lib/utils";

export function TeacherStudents({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading } = useTeacherEducation(workspaceId);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "online" | "offline">("all");

  const filtered = useMemo(() => {
    return hub.students.filter((s) => {
      const matchQ =
        !q ||
        s.name.toLowerCase().includes(q.toLowerCase()) ||
        s.email.toLowerCase().includes(q.toLowerCase());
      const matchStatus = statusFilter === "all" || s.status === statusFilter;
      return matchQ && matchStatus;
    });
  }, [hub.students, q, statusFilter]);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading students…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Students</h1>
        <p className="text-sm text-muted-foreground">Roster, performance snapshot, and contact</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[200px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search students…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex gap-1 rounded-lg border border-border p-1">
          {(["all", "online", "offline"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs capitalize transition-colors",
                statusFilter === s && "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]",
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <Panel title={`${filtered.length} students`} subtitle="In this workspace">
        {filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">No students match your filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-4">Name</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2 pr-4">Average</th>
                  <th className="pb-2 pr-4">Attendance</th>
                  <th className="pb-2">Pending work</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} className="border-b border-border/50">
                    <td className="py-3 pr-4">
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{s.email}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={s.status === "online" ? "default" : "secondary"}
                        className="capitalize"
                      >
                        {s.status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4">
                      {s.weightedAverage != null ? `${s.weightedAverage}%` : "—"}
                    </td>
                    <td className="py-3 pr-4">
                      {s.attendanceRate != null ? `${s.attendanceRate}%` : "—"}
                    </td>
                    <td className="py-3">{s.pendingAssignments ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
