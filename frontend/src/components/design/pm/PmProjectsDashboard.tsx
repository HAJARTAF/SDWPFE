import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type DesignPmProjectListItem } from "@/lib/api";
import { toast } from "sonner";
import { PmCreateProjectSheet } from "./PmCreateProjectSheet";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";
import { PmProjectCard } from "./PmProjectCard";
import { PmProjectDetails } from "./PmProjectDetails";
import { PmProjectEditDialog } from "./PmProjectEditDialog";

const PM_PROJECTS_KEY = "pm-projects";
const PM_HUB_KEY = "design-pm-hub";

export function PmProjectsDashboard({ workspaceId }: { workspaceId?: string; sector?: string }) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const projectsQuery = useQuery({
    queryKey: [PM_PROJECTS_KEY, workspaceId],
    queryFn: () => api.designPm.listProjects(workspaceId!),
    enabled,
    staleTime: 10_000,
    retry: false,
  });

  const isOffline = enabled && projectsQuery.isError;
  const projects = projectsQuery.data?.projects ?? [];

  const [reviewId, setReviewId] = useState<string | null>(null);
  const [editProject, setEditProject] = useState<DesignPmProjectListItem | null>(null);

  function refreshAll() {
    void queryClient.invalidateQueries({ queryKey: [PM_PROJECTS_KEY, workspaceId] });
    void queryClient.invalidateQueries({ queryKey: [PM_HUB_KEY, workspaceId] });
  }

  async function handleArchive(project: DesignPmProjectListItem) {
    if (!workspaceId) return;
    if (!confirm(`Archive project "${project.name}"? It will be hidden from the dashboard.`))
      return;
    try {
      await api.designPm.archiveProject(workspaceId, project.id);
      toast.success("Project archived");
      if (reviewId === project.id) setReviewId(null);
      refreshAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not archive project");
    }
  }

  if (!workspaceId) {
    return (
      <PmPage>
        <p className="text-sm text-muted-foreground">Select a workspace to manage projects.</p>
      </PmPage>
    );
  }

  if (projectsQuery.isLoading) return <PmLoading />;

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard Projects</h1>
          <p className="text-sm text-muted-foreground">
            Live workspace projects — review tasks, approvals, files, and team progress.
          </p>
        </div>
        {!isOffline && workspaceId ? (
          <PmCreateProjectSheet
            workspaceId={workspaceId}
            onCreated={(id) => {
              refreshAll();
              setReviewId(id);
            }}
          />
        ) : null}
      </div>

      {projectsQuery.isError ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 py-8 text-center text-sm text-destructive">
          Could not load projects. Check that the backend is running and you have PM access.
        </p>
      ) : projects.length === 0 ? (
        <p className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          No projects in this workspace. Create your first project to enable kanban, tasks, and
          approvals.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <PmProjectCard
              key={p.id}
              project={p}
              onReview={() => setReviewId(p.id)}
              onEdit={() => setEditProject(p)}
              onArchive={() => void handleArchive(p)}
              onDelete={() => void handleArchive(p)}
            />
          ))}
        </div>
      )}

      <PmProjectDetails
        workspaceId={workspaceId}
        projectId={reviewId}
        open={Boolean(reviewId)}
        onOpenChange={(o) => !o && setReviewId(null)}
        onRefreshList={refreshAll}
      />

      <PmProjectEditDialog
        workspaceId={workspaceId}
        project={editProject}
        open={Boolean(editProject)}
        onOpenChange={(o) => !o && setEditProject(null)}
        onSaved={() => {
          refreshAll();
          toast.success("Project updated");
        }}
      />
    </PmPage>
  );
}
