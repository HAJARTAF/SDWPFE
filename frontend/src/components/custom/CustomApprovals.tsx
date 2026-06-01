import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { api, ApiClientError, type CustomApproval } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { isWorkspaceAdmin } from "@/lib/workspaceAccess";

function entityTypeLabel(entityType: string) {
  return entityType.replace(/_/g, " ");
}

function ApprovalDetails({ approval: a }: { approval: CustomApproval }) {
  const meta: string[] = [];

  if (a.entityType === "daily_log") {
    if (a.logDate) meta.push(format(new Date(a.logDate), "MMM d, yyyy"));
    if (a.timeSpentMinutes) meta.push(`${a.timeSpentMinutes} min`);
    if (a.completionPercentage != null) meta.push(`${a.completionPercentage}% complete`);
    if (a.entityStatus) meta.push(a.entityStatus.replace(/_/g, " "));
  }

  if (a.entityType === "task") {
    if (a.entityStatus) meta.push(a.entityStatus.replace(/_/g, " "));
    if (a.taskPriority) meta.push(`${a.taskPriority} priority`);
    if (a.dueDate) meta.push(`Due ${format(new Date(a.dueDate), "MMM d")}`);
  }

  if (a.entityType === "calendar_entry" && a.eventStartAt) {
    meta.push(format(new Date(a.eventStartAt), "MMM d, h:mm a"));
    if (a.eventType) meta.push(a.eventType.replace(/-/g, " "));
  }

  return (
    <div className="mt-2 space-y-2">
      <div>
        <p className="font-medium leading-snug">
          {a.entityTitle ?? `${entityTypeLabel(a.entityType)} submission`}
        </p>
        <p className="mt-0.5 text-sm text-primary">
          Submitted by <span className="font-medium">{a.requestedByName ?? "Team member"}</span>
          {a.projectName ? (
            <>
              {" "}
              · Project <span className="font-medium text-foreground">{a.projectName}</span>
            </>
          ) : null}
        </p>
      </div>

      {meta.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {meta.map((m) => (
            <Badge key={m} variant="secondary" className="text-xs font-normal">
              {m}
            </Badge>
          ))}
        </div>
      ) : null}

      {a.entityDescription ? (
        <p className="text-sm text-muted-foreground whitespace-pre-wrap">{a.entityDescription}</p>
      ) : null}

      {a.blockers ? (
        <p className="rounded-md bg-amber-500/10 px-2 py-1.5 text-xs text-amber-800 dark:text-amber-200">
          <span className="font-medium">Blockers:</span> {a.blockers}
        </p>
      ) : null}

      {a.notes ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Notes:</span> {a.notes}
        </p>
      ) : null}

      {a.links && a.links.length > 0 ? (
        <ul className="space-y-1 text-xs">
          {a.links.map((link, i) =>
            link.url ? (
              <li key={i}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  {link.title?.trim() || link.url}
                </a>
              </li>
            ) : null,
          )}
        </ul>
      ) : null}
    </div>
  );
}

export function CustomApprovals({
  workspaceId,
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const queryClient = useQueryClient();
  const [reviewComment, setReviewComment] = useState<Record<string, string>>({});

  const approvalsQuery = useQuery({
    queryKey: ["custom-approvals", workspaceId],
    queryFn: () => api.customProductivity.listApprovals(workspaceId!, "pending"),
    enabled: Boolean(workspaceId),
  });

  const approvals = approvalsQuery.data?.approvals ?? [];
  const canReview =
    previewRole !== "viewer" &&
    previewRole !== "student" &&
    (!workspaceContext || isWorkspaceAdmin(workspaceContext.workspaceRole));

  async function review(
    approvalId: string,
    status: "approved" | "rejected" | "revision_requested",
  ) {
    if (!workspaceId) return;
    const comment = reviewComment[approvalId]?.trim();
    try {
      await api.customProductivity.reviewApproval(workspaceId, approvalId, {
        status,
        reviewComment: comment || undefined,
      });
      toast.success(`Marked as ${status.replace("_", " ")}`);
      setReviewComment((prev) => {
        const next = { ...prev };
        delete next[approvalId];
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ["custom-approvals", workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ["custom-hub", workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ["custom-daily-logs", workspaceId] });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Review failed");
    }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Approvals</h1>
        <p className="text-sm text-muted-foreground">
          Review tasks, files, and daily progress from your team.
        </p>
      </div>

      <Panel title="Pending" subtitle={`${approvals.length} awaiting review`}>
        {approvals.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No pending approvals.</p>
        ) : (
          <ul className="space-y-3">
            {approvals.map((a) => (
              <li key={a.id} className="rounded-lg border border-border/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Badge variant="outline" className="capitalize shrink-0">
                    {entityTypeLabel(a.entityType)}
                  </Badge>
                  {a.createdAt ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {format(new Date(a.createdAt), "MMM d, h:mm a")}
                    </span>
                  ) : null}
                </div>

                <ApprovalDetails approval={a} />

                {canReview ? (
                  <div className="mt-4 space-y-3 border-t border-border/60 pt-3">
                    <div className="space-y-1">
                      <Label htmlFor={`review-${a.id}`} className="text-xs">
                        Comment for submitter (optional)
                      </Label>
                      <Textarea
                        id={`review-${a.id}`}
                        rows={2}
                        placeholder="Feedback or reason for changes…"
                        value={reviewComment[a.id] ?? ""}
                        onChange={(e) =>
                          setReviewComment((prev) => ({ ...prev, [a.id]: e.target.value }))
                        }
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => review(a.id, "approved")}>
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => review(a.id, "revision_requested")}
                      >
                        Request changes
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => review(a.id, "rejected")}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
