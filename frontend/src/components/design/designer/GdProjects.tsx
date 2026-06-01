import { Link } from "@tanstack/react-router";
import { FolderKanban, CheckCircle2, Upload } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import type { GraphicDesignerHub } from "@/lib/api";

export function GdProjects({
  hub,
  workspaceId,
  sector,
}: {
  hub: GraphicDesignerHub;
  workspaceId?: string;
  sector: string;
}) {
  const search = (view: string) => ({ view, ws: workspaceId });

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="text-2xl font-semibold">Project Workspace</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Per-project tasks, uploads, assets & deadlines in one place.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {hub.projects.map((p) => {
          const projectTasks = hub.tasks.filter((t) => t.projectId === p.id);
          const projectUploads = hub.uploads.filter((u) => u.projectId === p.id);
          return (
            <div
              key={p.id}
              className="rounded-xl border border-border bg-card overflow-hidden hover:shadow-lg transition-shadow"
            >
              <div className="h-2" style={{ background: p.color ?? "var(--sector-primary)" }} />
              <div className="p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <FolderKanban className="h-6 w-6 text-[var(--sector-primary)] shrink-0" />
                  <div>
                    <h2 className="font-semibold text-lg">{p.name}</h2>
                    <p className="text-sm text-muted-foreground">
                      {p.clientName ?? "Internal"} · {p.status}
                    </p>
                  </div>
                </div>
                {p.progress != null && (
                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground mb-1">
                      <span>Progress</span>
                      <span>{p.progress}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full bg-[var(--sector-primary)] rounded-full"
                        style={{ width: `${p.progress}%` }}
                      />
                    </div>
                  </div>
                )}
                <div className="flex gap-4 text-sm">
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="h-4 w-4" />
                    {p.taskCount ?? projectTasks.length} tasks
                  </span>
                  <span className="flex items-center gap-1">
                    <Upload className="h-4 w-4" />
                    {p.uploadCount ?? projectUploads.length} uploads
                  </span>
                </div>
                <ul className="text-sm space-y-1 border-t pt-3">
                  {projectTasks.slice(0, 3).map((t) => (
                    <li key={t.id} className="truncate text-muted-foreground">
                      · {t.title}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/dashboard/$sector"
                  params={{ sector }}
                  search={search("design-tasks")}
                  className="text-sm font-medium text-[var(--sector-primary)] hover:underline"
                >
                  Open tasks →
                </Link>
              </div>
            </div>
          );
        })}
        {!hub.projects.length && (
          <Panel title="No projects">
            <p className="text-sm text-muted-foreground">Projects appear when PM creates them.</p>
          </Panel>
        )}
      </div>
    </div>
  );
}
