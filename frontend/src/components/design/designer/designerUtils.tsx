import { Badge } from "@/components/ui/badge";
import type { DesignerWorkflowStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

const WORKFLOW_STYLES: Record<string, string> = {
  pending: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  in_progress: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  waiting_feedback: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  revision_required: "bg-orange-500/15 text-orange-800 dark:text-orange-200",
  approved: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  completed: "bg-emerald-600/20 text-emerald-900 dark:text-emerald-100",
  blocked: "bg-red-500/15 text-red-800 dark:text-red-200",
};

const WORKFLOW_LABELS: Record<string, string> = {
  pending: "Pending",
  in_progress: "In Progress",
  waiting_feedback: "Waiting Feedback",
  revision_required: "Revision Required",
  approved: "Approved",
  completed: "Completed",
  blocked: "Blocked",
};

export function WorkflowBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn("font-normal border-0", WORKFLOW_STYLES[status] ?? "")}>
      {WORKFLOW_LABELS[status] ?? status}
    </Badge>
  );
}

export function PriorityDot({ priority }: { priority?: string }) {
  const colors: Record<string, string> = {
    urgent: "bg-red-500",
    high: "bg-orange-500",
    medium: "bg-amber-400",
    low: "bg-slate-400",
  };
  return (
    <span
      className={cn(
        "inline-block h-2 w-2 rounded-full",
        colors[priority ?? "medium"] ?? colors.medium,
      )}
    />
  );
}

export const NEXT_WORKFLOW: Partial<Record<DesignerWorkflowStatus, DesignerWorkflowStatus>> = {
  pending: "in_progress",
  in_progress: "waiting_feedback",
  waiting_feedback: "completed",
  revision_required: "in_progress",
  approved: "completed",
};
