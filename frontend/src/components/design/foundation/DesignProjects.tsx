import { useState } from "react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  useDesignProjects,
  useDesignFoundationMutations,
} from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignProjects({
  workspaceId,
  onSelectProject,
}: {
  workspaceId?: string;
  onSelectProject?: (projectId: string) => void;
}) {
  const { data, isLoading, isError, error } = useDesignProjects(workspaceId);
  const mutations = useDesignFoundationMutations(workspaceId ?? "");
  const [title, setTitle] = useState("");

  if (!workspaceId) return <DesignEmpty title="No workspace selected" />;
  if (isLoading) return <DesignLoading />;
  if (isError) return <DesignError message={error?.message ?? "Failed to load projects"} />;

  const projects = data?.projects ?? [];

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await mutations.createProject.mutateAsync({ title: title.trim(), status: "planning" });
    setTitle("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Projects</h1>
          <p className="text-sm text-muted-foreground">{projects.length} saved in database</p>
        </div>
        <form onSubmit={handleCreate} className="flex gap-2">
          <Input
            placeholder="New project title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-56"
          />
          <Button type="submit" disabled={mutations.createProject.isPending}>
            Create
          </Button>
        </form>
      </div>

      {projects.length === 0 ? (
        <DesignEmpty title="No projects yet" description="Create a project to begin." />
      ) : (
        <div className="grid gap-3">
          {projects.map((p) => (
            <Panel key={p.id} className="cursor-pointer transition hover:border-primary/40">
              <button
                type="button"
                className="w-full text-left"
                onClick={() => onSelectProject?.(p.id)}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-medium">{p.title ?? p.name}</p>
                    <p className="text-xs text-muted-foreground">{p.projectCode}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant="secondary">{p.status}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {p.completionPercentage ?? p.progress ?? 0}% complete
                    </span>
                  </div>
                </div>
              </button>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
