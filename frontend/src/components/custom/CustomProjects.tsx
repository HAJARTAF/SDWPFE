import { Link, useNavigate } from "@tanstack/react-router";
import { FolderKanban } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import { CustomCreateProjectSheet } from "./CustomCreateProjectSheet";
import { cn } from "@/lib/utils";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { customSectorWriteAllowed } from "@/modules/custom/customWriteAccess";

export function CustomProjects({
  workspaceId,
  sector,
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  sector: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const navigate = useNavigate();
  const { hub, isOffline } = useCustomProductivity(workspaceId);
  const queryClient = useQueryClient();

  const projectsQuery = useQuery({
    queryKey: ["custom-projects", workspaceId],
    queryFn: () => api.customProductivity.listProjects(workspaceId!),
    enabled: Boolean(workspaceId && !isOffline),
    retry: false,
  });

  const projects = isOffline ? hub.projects : (projectsQuery.data?.projects ?? hub.projects);

  const canCreateProjects = customSectorWriteAllowed(workspaceContext, previewRole, "tasksWrite");

  function handleProjectCreated(projectId: string) {
    void queryClient.invalidateQueries({ queryKey: ["custom-projects", workspaceId] });
    void queryClient.invalidateQueries({ queryKey: ["custom-productivity-hub", workspaceId] });
    void navigate({
      to: "/dashboard/$sector",
      params: { sector },
      search: { view: "board", ws: workspaceId, projectId },
    });
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">Workspaces → projects → lists → tasks</p>
        </div>
        {!isOffline && workspaceId && canCreateProjects ? (
          <CustomCreateProjectSheet workspaceId={workspaceId} onCreated={handleProjectCreated} />
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <div
            key={p.id}
            className={cn(
              "group rounded-xl border border-border bg-card p-5 transition-all",
              "hover:-translate-y-0.5 hover:border-[var(--sector-primary)]/40 hover:shadow-lg",
            )}
          >
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "board", ws: workspaceId, projectId: p.id }}
            >
              <div
                className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg"
                style={{
                  background: p.color ?? "var(--sector-glow)",
                  color: "var(--sector-primary)",
                }}
              >
                <FolderKanban className="h-5 w-5" />
              </div>
              <h3 className="font-semibold group-hover:text-[var(--sector-primary)]">{p.name}</h3>
              {p.description ? (
                <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{p.description}</p>
              ) : null}
            </Link>
            <div className="mt-3 flex gap-3 text-xs font-medium">
              <Link
                to="/dashboard/$sector"
                params={{ sector }}
                search={{ view: "board", ws: workspaceId, projectId: p.id }}
                className="text-[var(--sector-primary)]"
              >
                Kanban →
              </Link>
              <Link
                to="/dashboard/$sector"
                params={{ sector }}
                search={{ view: "project-detail", ws: workspaceId, projectId: p.id }}
                className="text-muted-foreground hover:text-[var(--sector-primary)]"
              >
                Details
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
