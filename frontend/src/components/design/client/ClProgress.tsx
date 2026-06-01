import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import type { DesignClientHub } from "@/lib/api";

export function ClProgress({ hub }: { hub: DesignClientHub }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Project progress</h1>
        <p className="text-sm text-muted-foreground">
          Status, milestones, and completion — only for projects shared with you.
        </p>
      </div>

      {hub.projects.length === 0 ? (
        <Panel title="No projects">
          <p className="text-sm text-muted-foreground">
            When your agency invites you to a project, it will appear here.
          </p>
        </Panel>
      ) : (
        hub.projects.map((p) => (
          <Panel key={p.id} title={p.name} subtitle={p.clientName || p.projectType}>
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{p.status}</Badge>
                {p.priority && <Badge variant="outline">{p.priority} priority</Badge>}
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>Progress</span>
                  <span>{p.progress ?? p.completionPercentage ?? 0}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted">
                  <div
                    className="h-2 rounded-full bg-[var(--sector-primary)]"
                    style={{ width: `${p.progress ?? p.completionPercentage ?? 0}%` }}
                  />
                </div>
              </div>
              {p.description && (
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{p.description}</p>
              )}
              {(p.milestones ?? []).length > 0 && (
                <div>
                  <p className="text-xs font-medium uppercase text-muted-foreground mb-2">
                    Milestones
                  </p>
                  <ul className="space-y-2">
                    {(p.milestones ?? []).map((m, i) => (
                      <li
                        key={`${p.id}-ms-${i}`}
                        className="flex items-center justify-between rounded border px-3 py-2 text-sm"
                      >
                        <span className={m.completed ? "line-through text-muted-foreground" : ""}>
                          {m.title}
                        </span>
                        {m.dueDate && (
                          <span className="text-xs text-muted-foreground">
                            {format(new Date(m.dueDate), "MMM d, yyyy")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3 text-sm">
                {p.startDate && (
                  <div>
                    <p className="text-xs text-muted-foreground">Start</p>
                    <p>{format(new Date(p.startDate), "MMM d, yyyy")}</p>
                  </div>
                )}
                {p.dueDate && (
                  <div>
                    <p className="text-xs text-muted-foreground">Deadline</p>
                    <p>{format(new Date(p.dueDate), "MMM d, yyyy")}</p>
                  </div>
                )}
              </div>
            </div>
          </Panel>
        ))
      )}
    </div>
  );
}
