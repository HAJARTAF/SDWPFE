import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STYLES: Record<string, string> = {
  submitted: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  under_review: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  changes_requested: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
  revised: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  rejected: "bg-red-500/15 text-red-700 dark:text-red-400",
  client_review: "bg-cyan-500/15 text-cyan-800 dark:text-cyan-400",
  published: "bg-emerald-600/20 text-emerald-800 dark:text-emerald-300",
};

export function ApprovalStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="secondary" className={cn("capitalize", STYLES[status] ?? "")}>
      {status.replace(/_/g, " ")}
    </Badge>
  );
}
