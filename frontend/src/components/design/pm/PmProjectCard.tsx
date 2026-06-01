import { format, formatDistanceToNow } from "date-fns";
import { Archive, Eye, Pencil, Trash2 } from "lucide-react";
import type { DesignPmProjectListItem } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function PmProjectCard({
  project,
  onReview,
  onEdit,
  onArchive,
  onDelete,
}: {
  project: DesignPmProjectListItem;
  onReview: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const stats = project.stats;
  const progress = project.progress ?? 0;
  const taskTotal = stats?.taskTotal ?? 0;
  const taskDone = stats?.taskDone ?? 0;

  return (
    <article className="flex flex-col rounded-xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">{project.name}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {project.clientName || "No client"}
          </p>
          {project.projectCode ? (
            <p className="mt-1 text-xs text-muted-foreground">{project.projectCode}</p>
          ) : null}
        </div>
        <Badge variant="outline" className="shrink-0 capitalize">
          {project.status ?? "planning"}
        </Badge>
      </div>

      <div className="mt-3 space-y-1 text-xs text-muted-foreground">
        {project.team?.marketingManagerName ? (
          <p>Marketing: {project.team.marketingManagerName}</p>
        ) : null}
        {project.team?.socialMediaManagerName ? (
          <p>Social: {project.team.socialMediaManagerName}</p>
        ) : null}
        {project.team?.designerNames?.length ? (
          <p>Design: {project.team.designerNames.join(", ")}</p>
        ) : null}
      </div>

      <div className="mt-4">
        <div className="mb-1 flex justify-between text-xs">
          <span>Progress</span>
          <span>{progress}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${progress}%`, background: "var(--sector-primary)" }}
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <Badge variant="secondary">
          Tasks {taskDone}/{taskTotal}
        </Badge>
        {(stats?.pendingApprovals ?? 0) > 0 ? (
          <Badge variant="destructive">{stats?.pendingApprovals} pending approvals</Badge>
        ) : null}
        {project.priority ? (
          <Badge variant="outline" className="capitalize">
            {project.priority}
          </Badge>
        ) : null}
      </div>

      {project.dueDate ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Due {format(new Date(project.dueDate), "MMM d, yyyy")}
        </p>
      ) : null}

      {stats?.lastActivityAt ? (
        <p className="mt-1 truncate text-xs text-muted-foreground">
          {stats.lastActivityTitle ?? "Activity"} ·{" "}
          {formatDistanceToNow(new Date(stats.lastActivityAt), { addSuffix: true })}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
        <Button size="sm" variant="default" onClick={onReview}>
          <Eye className="mr-1 h-3.5 w-3.5" /> Review
        </Button>
        <Button size="sm" variant="outline" onClick={onEdit}>
          <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
        </Button>
        <Button size="sm" variant="ghost" onClick={onArchive}>
          <Archive className="mr-1 h-3.5 w-3.5" /> Archive
        </Button>
        <Button size="sm" variant="ghost" className="text-destructive" onClick={onDelete}>
          <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
        </Button>
      </div>
    </article>
  );
}
