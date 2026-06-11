import { Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/dashboard/widgets";
import { STARTUP_PROJECT_VIEWS, useStartupProject } from "@/modules/startup/StartupProjectContext";

export function StartupProjectBar({ showQuickLinks = true }: { showQuickLinks?: boolean }) {
  const {
    projects,
    projectsLoading,
    activeProjectId,
    setActiveProjectId,
    linkToView,
    projectName,
  } = useStartupProject();

  if (projectsLoading && projects.length === 0) return null;
  if (projects.length === 0) return null;

  return (
    <Panel className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1 space-y-1">
          <Label htmlFor="startup-active-project" className="text-xs text-muted-foreground">
            Active project
          </Label>
          <select
            id="startup-active-project"
            className="flex h-9 w-full max-w-md rounded-md border border-input bg-background px-3 text-sm"
            value={activeProjectId ?? ""}
            onChange={(e) => setActiveProjectId(e.target.value || undefined)}
          >
            <option value="">All projects (workspace)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
        {activeProjectId ? (
          <p className="text-xs text-muted-foreground pb-2 flex items-center gap-1">
            <Link2 className="h-3.5 w-3.5" />
            Linked to{" "}
            <span className="font-medium text-foreground">{projectName(activeProjectId)}</span>
          </p>
        ) : (
          <p className="text-xs text-muted-foreground pb-2">
            Select a project to link tasks, docs, and releases.
          </p>
        )}
      </div>
      {showQuickLinks && activeProjectId ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          {STARTUP_PROJECT_VIEWS.map((item) => (
            <Button
              key={item.view}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => linkToView(item.view, activeProjectId)}
            >
              {item.label}
            </Button>
          ))}
        </div>
      ) : null}
    </Panel>
  );
}

export function StartupProjectMeta({
  projectId,
  className,
}: {
  projectId?: string;
  className?: string;
}) {
  const { activeProjectId, projectName } = useStartupProject();
  if (!projectId || activeProjectId) return null;
  return (
    <p className={className ?? "text-xs text-muted-foreground"}>
      Project: <span className="font-medium">{projectName(projectId)}</span>
    </p>
  );
}
