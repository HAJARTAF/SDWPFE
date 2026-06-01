import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import type { DesignPmTeamMember } from "@/lib/api";

export function PmTeamWorkingPanel({ team }: { team: DesignPmTeamMember[] }) {
  if (!team.length) {
    return <p className="text-sm text-muted-foreground">No team members assigned.</p>;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {team.map((m) => (
        <li key={m.userId} className="rounded-lg border border-border bg-card p-3 shadow-sm">
          <div className="flex items-start gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold"
              aria-hidden
            >
              {m.name?.slice(0, 2).toUpperCase() ?? "?"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium text-sm">{m.name}</span>
                <span
                  className={cn(
                    "h-2 w-2 shrink-0 rounded-full",
                    m.online ? "bg-emerald-500" : "bg-muted-foreground/40",
                  )}
                  title={m.online ? "Online" : "Offline"}
                />
              </div>
              <p className="text-xs text-muted-foreground">{m.role}</p>
              {m.activeTaskTitle ? (
                <p className="mt-1 truncate text-xs">
                  Working on: <span className="font-medium">{m.activeTaskTitle}</span>
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">No active task</p>
              )}
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-[var(--sector-primary)] transition-all"
                  style={{ width: `${m.progressPercent}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {m.progressPercent}% · {m.openTasks} open task{m.openTasks === 1 ? "" : "s"}
                {m.lastActivityAt
                  ? ` · ${formatDistanceToNow(new Date(m.lastActivityAt), { addSuffix: true })}`
                  : ""}
              </p>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
