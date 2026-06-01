import { Link } from "@tanstack/react-router";
import type { HrHub } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrStatCard } from "@/modules/hr/hrShared";

export function HrOverview({
  hub,
  workspaceId,
  sector,
}: {
  hub: HrHub;
  workspaceId: string;
  sector: string;
}) {
  const o = hub.overview;
  const search = (view: string) => ({ view, ws: workspaceId });

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <HrPageHeader
        eyebrow="Human Resources"
        title="HR overview"
        description="Live workforce metrics from your MongoDB-backed HR workspace."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <HrStatCard label="Total employees" value={o.totalEmployees} />
        <HrStatCard label="Active" value={o.activeEmployees} />
        <HrStatCard label="Present today" value={o.presentToday} />
        <HrStatCard label="On leave" value={o.onLeaveToday} accent={o.onLeaveToday > 0} />
        <HrStatCard label="Absent today" value={o.absentToday} />
        <HrStatCard label="Pending leaves" value={o.pendingLeaveRequests} accent />
        <HrStatCard label="Pending requests" value={o.pendingRequests} />
        <HrStatCard
          label="Payroll (month)"
          value={o.payrollThisMonth.toLocaleString(undefined, {
            style: "currency",
            currency: "USD",
            maximumFractionDigits: 0,
          })}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Pending leave requests">
          {hub.pendingLeaves.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending leave requests.</p>
          ) : (
            <ul className="space-y-2">
              {hub.pendingLeaves.slice(0, 8).map((l) => (
                <li key={l.id} className="flex justify-between text-sm">
                  <span>{l.leaveType.replace(/_/g, " ")}</span>
                  <span className="text-muted-foreground">{l.status}</span>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={search("leaves")}
            className="mt-3 inline-block text-xs text-primary underline"
          >
            Manage leaves
          </Link>
        </Panel>

        <Panel title="Announcements">
          {hub.announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No announcements yet.</p>
          ) : (
            <ul className="space-y-2">
              {hub.announcements.slice(0, 5).map((a) => (
                <li key={a.id}>
                  <p className="text-sm font-medium">{a.title}</p>
                  {a.body ? (
                    <p className="text-xs text-muted-foreground line-clamp-2">{a.body}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Upcoming meetings">
        {hub.meetings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No upcoming meetings scheduled.</p>
        ) : (
          <ul className="space-y-2">
            {hub.meetings.map((m) => (
              <li key={m.id} className="text-sm space-y-0.5">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{m.title}</span>
                  <span className="text-muted-foreground shrink-0">
                    {new Date(m.scheduledAt).toLocaleString()}
                  </span>
                </div>
                {m.attendeeNames && m.attendeeNames.length > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    People concerned: {m.attendeeNames.join(", ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
