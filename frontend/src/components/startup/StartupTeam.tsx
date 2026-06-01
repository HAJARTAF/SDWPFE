import type { StartupHub } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { StartupPageHeader } from "@/modules/startup/startupShared";
import { PresenceDot } from "@/modules/startup/startupShared";
import { useStartupPresence } from "@/modules/startup/useStartupPresence";

export function StartupTeam({
  hub,
  workspaceId,
}: {
  hub: StartupHub;
  workspaceId: string;
}) {
  const { presence } = useStartupPresence(workspaceId);

  const merged = hub.members.map((m) => {
    const p = presence.find((x) => String(x.userId) === String(m.user?.id));
    return { ...m, live: p };
  });

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Team"
        title="Team management"
        description="Workload, presence, and roles — live via Socket.io."
      />
      <ul className="space-y-2">
        {merged.map((m) => (
          <Panel key={m.id}>
            <div className="flex items-center gap-3">
              <PresenceDot
                status={m.live?.status ?? m.presence?.status}
                active={m.live?.isActive ?? m.presence?.isActive}
              />
              <div className="flex-1">
                <p className="font-medium">{m.user?.name ?? "Member"}</p>
                <p className="text-xs text-muted-foreground">{m.workspaceRole}</p>
              </div>
              <span className="text-xs text-muted-foreground">
                {m.live?.lastSeenAt
                  ? new Date(m.live.lastSeenAt).toLocaleTimeString()
                  : m.presence?.lastSeenAt
                    ? new Date(m.presence.lastSeenAt).toLocaleTimeString()
                    : ""}
              </span>
            </div>
          </Panel>
        ))}
      </ul>
      {hub.dailyLogs.length > 0 ? (
        <Panel title="Recent daily logs">
          <ul className="text-sm space-y-2">
            {hub.dailyLogs.slice(0, 5).map((log) => (
              <li key={log.id}>
                <span className="font-medium">{log.workedHours}h</span>
                <span className="text-muted-foreground"> — {log.completedWork?.slice(0, 80)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
