import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import type { StartupHub } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { StartupPageHeader, StartupStatCard } from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";

export function StartupDeveloperDashboard({
  hub,
  workspaceId,
  sector,
}: {
  hub: StartupHub;
  workspaceId: string;
  sector: string;
}) {
  const { linkToView, setActiveProjectId } = useStartupProject();
  const search = (view: string, projectId?: string) => ({
    view,
    ws: workspaceId,
    ...(projectId ? { projectId } : {}),
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <StartupPageHeader
        eyebrow="Developer"
        title="My workspace"
        description="Projects your product manager assigned to you, with tasks, specs, and delivery context."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StartupStatCard label="Assigned projects" value={hub.stats.projectCount} />
        <StartupStatCard label="My open tasks" value={hub.tasksDue.length} />
        <StartupStatCard label="Active sprints" value={hub.stats.activeSprintCount} />
        <StartupStatCard
          label="Open bugs"
          value={hub.stats.openBugCount}
          accent={hub.stats.criticalBugs > 0}
        />
      </div>

      <Panel title="Assigned projects">
        {hub.projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You are not on any project yet. Ask your product manager to assign you under{" "}
            <strong>Projects → Assigned developers</strong>.
          </p>
        ) : (
          <ul className="space-y-4">
            {hub.projects.map((p) => (
              <li key={p.id} className="rounded-lg border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{p.title}</h3>
                    {p.productManager ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Product manager:{" "}
                        <span className="font-medium text-foreground">
                          {p.productManager.name}
                        </span>
                        {p.productManager.email ? ` · ${p.productManager.email}` : ""}
                      </p>
                    ) : null}
                  </div>
                  <span className="text-xs rounded-full bg-muted px-2 py-0.5 capitalize">
                    {p.status?.replace(/_/g, " ") ?? "planning"}
                  </span>
                </div>
                {p.description ? (
                  <p className="mt-3 text-sm text-muted-foreground whitespace-pre-wrap line-clamp-4">
                    {p.description}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={() => setActiveProjectId(p.id)}>
                    Focus project
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => linkToView("tasks", p.id)}
                  >
                    My tasks
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => linkToView("specs", p.id)}
                  >
                    Specs
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => linkToView("sprints", p.id)}
                  >
                    Sprint board
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Link
          to="/dashboard/$sector"
          params={{ sector }}
          search={search("projects")}
          className="mt-4 inline-block text-sm text-primary underline"
        >
          View full project briefs
        </Link>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Tasks due">
          {hub.tasksDue.length === 0 ? (
            <p className="text-sm text-muted-foreground">No open tasks assigned to you.</p>
          ) : (
            <ul className="space-y-2">
              {hub.tasksDue.slice(0, 8).map((t) => (
                <li key={t.id} className="text-sm">
                  <span className="font-medium">{t.title}</span>
                  <span className="ml-2 text-xs text-muted-foreground capitalize">
                    {t.priority} · {t.status.replace(/_/g, " ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={search("tasks")}
            className="mt-3 inline-block text-xs text-primary underline"
          >
            Open my tasks
          </Link>
        </Panel>
        <Panel title="Milestones on your projects">
          {hub.roadmap.length === 0 ? (
            <p className="text-sm text-muted-foreground">No roadmap milestones yet.</p>
          ) : (
            <ul className="space-y-2">
              {hub.roadmap.slice(0, 6).map((r) => (
                <li key={r.id} className="text-sm">
                  <span className="font-medium">{r.milestone}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {r.progress ?? 0}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Recent activity">
        {hub.activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity on your projects yet.</p>
        ) : (
          <ul className="space-y-2">
            {hub.activity.slice(0, 8).map((a) => (
              <li key={a.id} className="text-sm">
                <span className="font-medium">{a.title}</span>
                {a.createdAt ? (
                  <span className="ml-2 text-xs text-muted-foreground">
                    {format(new Date(a.createdAt), "MMM d, HH:mm")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
