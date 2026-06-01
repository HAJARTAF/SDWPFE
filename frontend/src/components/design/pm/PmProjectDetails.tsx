import { useEffect, useState } from "react";
import { format } from "date-fns";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PmTaskReviewPanel } from "./PmTaskReviewPanel";
import { PmTeamWorkingPanel } from "./PmTeamWorkingPanel";
import { PmProjectDiscussion } from "./PmProjectDiscussion";
import { PmProjectFilesPanel } from "./PmProjectFilesPanel";
import { PmProjectApprovalsPanel } from "./PmProjectApprovalsPanel";
import { PmProjectOverviewTab } from "./PmProjectOverviewTab";
import { PmProjectCalendarTab } from "./PmProjectCalendarTab";
import { PmLoading } from "./PmLayout";

const TABS = [
  ["overview", "Overview"],
  ["tasks", "Tasks"],
  ["team", "Team workflow"],
  ["files", "Files"],
  ["discussion", "Discussions"],
  ["calendar", "Calendar"],
  ["approvals", "Approvals"],
  ["activity", "Activity"],
] as const;

type TabId = (typeof TABS)[number][0];

export function PmProjectDetails({
  workspaceId,
  projectId,
  open,
  onOpenChange,
  onRefreshList,
  initialTab,
}: {
  workspaceId: string;
  projectId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefreshList: () => void;
  initialTab?: TabId;
}) {
  const queryClient = useQueryClient();
  const reviewQuery = useQuery({
    queryKey: ["pm-project-review", workspaceId, projectId],
    queryFn: () => api.designPm.getProject(workspaceId, projectId!),
    enabled: Boolean(workspaceId && projectId && open),
  });

  const [tab, setTab] = useState<TabId>(initialTab ?? "overview");

  useEffect(() => {
    if (open && initialTab) setTab(initialTab);
  }, [open, initialTab, projectId]);
  const review = reviewQuery.data;

  const refresh = () => {
    void reviewQuery.refetch();
    void queryClient.invalidateQueries({ queryKey: ["pm-projects", workspaceId] });
    onRefreshList();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl lg:max-w-5xl">
        {reviewQuery.isLoading ? (
          <PmLoading />
        ) : !review ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Project not found.</p>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle className="pr-8 text-left">{review.project.name}</SheetTitle>
              <p className="text-left text-sm text-muted-foreground">
                {review.client?.companyName ?? review.project.clientName ?? "No client"} ·{" "}
                {review.project.projectCode}
              </p>
            </SheetHeader>

            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant="outline" className="capitalize">
                {review.project.status}
              </Badge>
              <Badge variant="secondary">{review.project.progress ?? 0}% complete</Badge>
              <Badge variant="secondary">{review.approvalSummary.pending} pending approvals</Badge>
              <Badge variant="outline">{review.taskCount} tasks</Badge>
            </div>

            {review.project.description ? (
              <p className="mt-3 text-sm text-muted-foreground whitespace-pre-wrap">
                {review.project.description}
              </p>
            ) : null}

            <div className="mt-6 flex flex-wrap gap-2 border-b border-border pb-2">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    tab === id
                      ? "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              {tab === "overview" ? <PmProjectOverviewTab review={review} /> : null}

              {tab === "team" ? <PmTeamWorkingPanel team={review.teamWorking ?? []} /> : null}

              {tab === "calendar" && projectId ? (
                <PmProjectCalendarTab workspaceId={workspaceId} projectId={projectId} />
              ) : null}

              {tab === "discussion" ? (
                <PmProjectDiscussion
                  workspaceId={workspaceId}
                  projectId={review.project.id}
                  discussion={review.discussion}
                  members={review.members}
                  onRefresh={refresh}
                />
              ) : null}

              {tab === "tasks" ? (
                <PmTaskReviewPanel
                  workspaceId={workspaceId}
                  projectId={review.project.id}
                  review={review}
                  onRefresh={refresh}
                />
              ) : null}

              {tab === "approvals" ? (
                <PmProjectApprovalsPanel
                  workspaceId={workspaceId}
                  projectId={review.project.id}
                  approvals={review.approvals}
                  onRefresh={refresh}
                />
              ) : null}

              {tab === "files" ? (
                <PmProjectFilesPanel
                  workspaceId={workspaceId}
                  projectId={review.project.id}
                  files={review.files ?? []}
                  onRefresh={refresh}
                />
              ) : null}

              {tab === "activity" ? (
                <ul className="max-h-[520px] space-y-2 overflow-y-auto">
                  {review.activities.length === 0 ? (
                    <li className="text-sm text-muted-foreground">No activity yet.</li>
                  ) : (
                    review.activities.map((a) => (
                      <li key={a.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                        <p className="font-medium">{a.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.actorName ?? "System"}
                          {a.createdAt
                            ? ` · ${format(new Date(a.createdAt), "MMM d, h:mm a")}`
                            : ""}
                        </p>
                        {a.body ? <p className="mt-1 text-muted-foreground">{a.body}</p> : null}
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
