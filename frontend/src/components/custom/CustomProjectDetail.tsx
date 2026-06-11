import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link } from "@tanstack/react-router";
import { api, resolveUploadUrl } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";

const TABS = ["overview", "tasks", "files", "calendar", "resources", "activity"] as const;

export function CustomProjectDetail({
  workspaceId,
  projectId,
  sector,
  workspaceContext: _workspaceContext,
  previewRole: _previewRole,
}: {
  workspaceId?: string;
  projectId?: string;
  sector: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("overview");

  const detailQuery = useQuery({
    queryKey: ["custom-project-detail", workspaceId, projectId],
    queryFn: () => api.customProductivity.getProjectDetail(workspaceId!, projectId!),
    enabled: Boolean(workspaceId && projectId),
  });

  const detail = detailQuery.data;

  if (!projectId) {
    return (
      <p className="text-sm text-muted-foreground">
        Select a project from{" "}
        <Link
          to="/dashboard/$sector"
          params={{ sector }}
          search={{ view: "projects", ws: workspaceId }}
        >
          Projects
        </Link>
        .
      </p>
    );
  }

  if (detailQuery.isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading project…</p>;
  }

  if (!detail) {
    return <p className="text-sm text-destructive">Project not found.</p>;
  }

  const { project, tasks, documents, events, resources, pendingApprovals, activities } = detail;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
          {project.description ? (
            <p className="mt-1 text-sm text-muted-foreground">{project.description}</p>
          ) : null}
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold">{project.progress ?? 0}%</p>
          <p className="text-xs text-muted-foreground">Progress</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {TABS.map((t) => (
          <Button
            key={t}
            size="sm"
            variant={tab === t ? "default" : "ghost"}
            className="capitalize"
            onClick={() => setTab(t)}
          >
            {t}
          </Button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Panel title="Tasks" subtitle={`${tasks.length} total`}>
            <p className="text-sm">{tasks.filter((t) => t.status === "done").length} completed</p>
          </Panel>
          <Panel title="Files" subtitle={`${documents.length} uploaded`}>
            <p className="text-sm">{pendingApprovals.length} pending approvals</p>
          </Panel>
          <Panel title="Resources" subtitle={`${resources.length} links`}>
            <p className="text-sm text-muted-foreground">Linked files and references.</p>
          </Panel>
        </div>
      ) : null}

      {tab === "tasks" ? (
        <Panel title="Tasks">
          <ul className="space-y-2">
            {tasks.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between rounded border px-3 py-2 text-sm"
              >
                <span>{t.title}</span>
                <Badge variant="secondary" className="capitalize">
                  {t.status?.replace("_", " ")}
                </Badge>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {tab === "files" ? (
        <Panel title="Files">
          <ul className="space-y-2">
            {documents.map((d) => (
              <li
                key={d.id}
                className="flex items-center justify-between rounded border px-3 py-2 text-sm"
              >
                <span>{d.name}</span>
                <div className="flex items-center gap-2">
                  {d.approvalStatus && d.approvalStatus !== "none" ? (
                    <Badge variant="outline">{d.approvalStatus}</Badge>
                  ) : null}
                  {d.url ? (
                    <a
                      href={resolveUploadUrl(d.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary text-xs hover:underline"
                    >
                      Open
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {tab === "calendar" ? (
        <Panel title="Calendar">
          <ul className="space-y-2">
            {events.map((e) => (
              <li key={e.id} className="rounded border px-3 py-2 text-sm">
                <p className="font-medium">{e.title}</p>
                <p className="text-xs text-muted-foreground">
                  {format(new Date(e.startAt), "MMM d, h:mm a")} · {e.eventType}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {tab === "resources" ? (
        <Panel title="Resources">
          <ul className="space-y-2">
            {resources.map((r) => (
              <li key={r.id} className="flex justify-between rounded border px-3 py-2 text-sm">
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  {r.title}
                </a>
                <span className="text-xs capitalize text-muted-foreground">{r.type}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {tab === "activity" ? (
        <Panel title="Activity">
          <ul className="space-y-2">
            {activities.map((a) => (
              <li key={a.id} className="rounded border px-3 py-2 text-sm">
                <p className="font-medium">{a.title}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {a.type.replace(/_/g, " ")}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
