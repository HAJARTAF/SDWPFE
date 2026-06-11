import { format } from "date-fns";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
import { statusLabel, statusVariant } from "@/modules/education/student/utils";

const PIE_COLORS = ["#22c55e", "#ef4444", "#f59e0b", "#6366f1"];

export function StudentAttendance({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading } = useStudentEducation(workspaceId);
  const { attendance } = hub;
  const { summary, byCourse, records } = attendance;

  const pieData = [
    { name: "Present", value: summary.present },
    { name: "Absent", value: summary.absences },
    { name: "Late", value: summary.late },
    { name: "Excused", value: summary.excused },
  ].filter((d) => d.value > 0);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading attendance…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Attendance</h1>
        <p className="text-sm text-muted-foreground">Presence across your enrolled courses</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: "Attendance rate", value: `${summary.rate}%` },
          { label: "Sessions", value: String(summary.total) },
          { label: "Absences", value: String(summary.absences) },
          { label: "Late arrivals", value: String(summary.late) },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Breakdown">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label
                >
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="By course">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCourse}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="course" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="rate" fill="var(--sector-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Recent records">
        <ul className="divide-y divide-border">
          {records.slice(0, 12).map((r) => (
            <li key={r.id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <span className="font-medium">{r.sessionTitle ?? r.course}</span>
                <span className="ml-2 text-muted-foreground">
                  {format(new Date(r.date), "MMM d, yyyy")}
                  {r.startTime ? ` · ${r.startTime}${r.endTime ? `–${r.endTime}` : ""}` : ""}
                </span>
              </div>
              <Badge variant={statusVariant(r.status)}>{statusLabel(r.status)}</Badge>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
