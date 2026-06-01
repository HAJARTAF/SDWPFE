import { Link } from "@tanstack/react-router";
import type { HrHub } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrStatCard } from "@/modules/hr/hrShared";

export function EmployeeHome({
  hub,
  workspaceId,
  sector,
}: {
  hub: HrHub;
  workspaceId: string;
  sector: string;
}) {
  const search = (view: string) => ({ view, ws: workspaceId });
  const today = hub.todayAttendance[0];
  const net =
    hub.recentPayrollLine && typeof hub.recentPayrollLine.netPay === "number"
      ? hub.recentPayrollLine.netPay
      : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <HrPageHeader
        eyebrow="Employee"
        title={hub.myEmployee?.fullName ?? "My workspace"}
        description="Your attendance, pay, leave balance, and HR updates."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <HrStatCard
          label="Today's status"
          value={today?.status?.replace(/_/g, " ") ?? "Not clocked in"}
        />
        <HrStatCard label="Open tasks" value={hub.tasks.length} />
        <HrStatCard label="Unread notifications" value={hub.notifications.length} accent />
        <HrStatCard
          label="Recent net pay"
          value={
            net != null
              ? net.toLocaleString(undefined, { style: "currency", currency: "USD" })
              : "—"
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Announcements">
          {hub.announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No announcements.</p>
          ) : (
            <ul className="space-y-2">
              {hub.announcements.map((a) => (
                <li key={a.id}>
                  <p className="text-sm font-medium">{a.title}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Quick links">
          <div className="flex flex-wrap gap-2">
            {(["attendance", "leaves", "salary", "documents"] as const).map((v) => (
              <Link
                key={v}
                to="/dashboard/$sector"
                params={{ sector }}
                search={search(v)}
                className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
              >
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </Link>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
