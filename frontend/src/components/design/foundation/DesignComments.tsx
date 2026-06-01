import { useState } from "react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  useDesignComments,
  useDesignProjects,
  useDesignFoundationMutations,
} from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignComments({
  workspaceId,
  projectId: fixedProjectId,
}: {
  workspaceId?: string;
  projectId?: string;
}) {
  const projects = useDesignProjects(workspaceId);
  const [projectId, setProjectId] = useState(fixedProjectId ?? "");
  const activeProjectId = fixedProjectId ?? projectId;
  const { data, isLoading, isError, error } = useDesignComments(
    workspaceId,
    activeProjectId || undefined,
  );
  const mutations = useDesignFoundationMutations(workspaceId ?? "");
  const [content, setContent] = useState("");

  if (!workspaceId) return <DesignEmpty title="No workspace selected" />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim() || !activeProjectId) return;
    await mutations.createComment.mutateAsync({
      projectId: activeProjectId,
      content: content.trim(),
    });
    setContent("");
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Comments</h1>

      {!fixedProjectId && projects.data?.projects?.length ? (
        <select
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
        >
          <option value="">Select project</option>
          {projects.data.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title ?? p.name}
            </option>
          ))}
        </select>
      ) : null}

      {activeProjectId ? (
        <Panel>
          <form onSubmit={submit} className="space-y-2">
            <Textarea
              placeholder="Write a comment…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
            <Button type="submit" disabled={mutations.createComment.isPending}>
              Post comment
            </Button>
          </form>
        </Panel>
      ) : (
        <DesignEmpty title="Select a project" />
      )}

      {activeProjectId && isLoading ? (
        <DesignLoading />
      ) : isError ? (
        <DesignError message={error?.message ?? "Failed to load comments"} />
      ) : (data?.comments?.length ?? 0) === 0 ? (
        <DesignEmpty title="No comments yet" />
      ) : (
        <ul className="space-y-2">
          {data!.comments.map((c) => (
            <Panel key={c.id}>
              <p className="text-sm">{c.content}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {c.createdAt ? new Date(c.createdAt).toLocaleString() : ""}
                {c.edited ? " · edited" : ""}
              </p>
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
