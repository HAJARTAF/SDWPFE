import { format } from "date-fns";
import { ExternalLink } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DesignClientHub } from "@/lib/api";

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  in_review: "In review",
  approved: "Approved",
  rejected: "Rejected",
  client_review: "Your review",
};

export function ClDeliverables({ hub }: { hub: DesignClientHub }) {
  const projectName = (id?: string) =>
    hub.projects.find((p) => p.id === id)?.name ?? "Project";

  const previews = hub.deliverables;
  const pendingApprovals = hub.approvals.filter((a) => a.status === "client_review");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Deliverables</h1>
        <p className="text-sm text-muted-foreground">
          Previews and files shared for your review — no internal work-in-progress.
        </p>
      </div>

      {pendingApprovals.length > 0 && (
        <Panel title="Awaiting your validation" subtitle={`${pendingApprovals.length} item(s)`}>
          <ul className="space-y-2">
            {pendingApprovals.map((a) => (
              <li key={a.id} className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                <p className="font-medium">{a.title}</p>
                <p className="text-xs text-muted-foreground">{projectName(a.projectId)}</p>
                <Badge className="mt-2" variant="secondary">
                  {STATUS_LABEL[a.status] ?? a.status}
                </Badge>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Creative files" subtitle="Shared deliverables">
        {previews.length === 0 ? (
          <p className="text-sm text-muted-foreground">No deliverables published yet.</p>
        ) : (
          <ul className="space-y-3">
            {previews.map((u) => (
              <li
                key={u.id}
                className="flex flex-col gap-2 rounded-lg border border-border/60 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">{u.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {projectName(u.projectId)} · v{u.currentVersion ?? 1} ·{" "}
                    {u.updatedAt ? format(new Date(u.updatedAt), "MMM d, yyyy") : ""}
                  </p>
                  <Badge variant="outline" className="mt-1">
                    {STATUS_LABEL[u.status ?? ""] ?? u.status}
                  </Badge>
                </div>
                {u.fileUrl && u.status === "approved" && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={u.fileUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-3.5 w-3.5 mr-1" /> Preview
                    </a>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
