import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare } from "lucide-react";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { PmProjectDetails } from "./PmProjectDetails";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";

export function PmDiscussionsHub({ workspaceId }: { workspaceId?: string }) {
  const [openProjectId, setOpenProjectId] = useState<string | null>(null);

  const projectsQuery = useQuery({
    queryKey: ["pm-projects", workspaceId],
    queryFn: () => api.designPm.listProjects(workspaceId!),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  if (!workspaceId) {
    return (
      <PmPage>
        <p className="text-sm text-muted-foreground">Select a workspace to view discussions.</p>
      </PmPage>
    );
  }

  if (projectsQuery.isLoading) return <PmLoading />;

  const projects = projectsQuery.data?.projects ?? [];

  return (
    <PmPage>
      {projectsQuery.isError ? <PmOfflineBanner /> : null}
      <div>
        <h1 className="text-2xl font-semibold">Project discussions</h1>
        <p className="text-sm text-muted-foreground">
          Team threads, mentions, and file comments per project — all from live workspace data.
        </p>
      </div>

      {projects.length === 0 ? (
        <p className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          No projects yet. Create a project to start team discussions.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <Panel key={p.id} title={p.name} subtitle={p.projectCode ?? undefined}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="capitalize">
                  {p.status}
                </Badge>
                <Badge variant="secondary">{p.progress ?? 0}%</Badge>
              </div>
              {p.stats?.lastActivityTitle ? (
                <p className="mt-3 text-sm text-muted-foreground line-clamp-2">
                  {p.stats.lastActivityTitle}
                </p>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">No recent activity.</p>
              )}
              <Button
                className="mt-4 w-full"
                variant="secondary"
                onClick={() => setOpenProjectId(p.id)}
              >
                <MessageSquare className="mr-2 h-4 w-4" />
                Open discussion
              </Button>
            </Panel>
          ))}
        </div>
      )}

      <PmProjectDetails
        workspaceId={workspaceId}
        projectId={openProjectId}
        open={Boolean(openProjectId)}
        onOpenChange={(o) => !o && setOpenProjectId(null)}
        onRefreshList={() => void projectsQuery.refetch()}
        initialTab="discussion"
      />
    </PmPage>
  );
}
