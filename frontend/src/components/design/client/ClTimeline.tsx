import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import type { DesignClientHub } from "@/lib/api";

export function ClTimeline({ hub }: { hub: DesignClientHub }) {
  const projectName = (id?: string) =>
    hub.projects.find((p) => p.id === id)?.name ?? "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Timeline</h1>
        <p className="text-sm text-muted-foreground">
          Milestones, completed steps, and validations on your projects.
        </p>
      </div>

      <Panel title="Activity">
        {hub.timeline.length === 0 ? (
          <p className="text-sm text-muted-foreground">No timeline events yet.</p>
        ) : (
          <ol className="relative border-l border-border ml-2 space-y-6">
            {hub.timeline.map((item) => (
              <li key={item.id} className="ml-6">
                <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border border-background bg-[var(--sector-primary)]" />
                <time className="text-xs text-muted-foreground">
                  {item.at ? format(new Date(item.at), "MMM d, yyyy · HH:mm") : ""}
                </time>
                <p className="font-medium">{item.title}</p>
                {item.body && (
                  <p className="text-sm text-muted-foreground">{item.body}</p>
                )}
                {item.projectId && projectName(item.projectId) && (
                  <p className="text-xs text-muted-foreground mt-1">
                    {projectName(item.projectId)}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}
