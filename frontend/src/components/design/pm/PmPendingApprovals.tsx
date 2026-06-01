import type { DesignApprovalItem } from "@/lib/api";
import { ApprovalStatusBadge } from "../approvals/ApprovalStatusBadge";

export function PmPendingApprovals({
  items,
  onSelect,
}: {
  items: DesignApprovalItem[];
  onSelect: (id: string) => void;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground py-8 text-center">No pending items.</p>;
  }
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {items.map((a) => (
        <li key={a.id}>
          <button
            type="button"
            onClick={() => onSelect(a.id)}
            className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
          >
            <div className="min-w-0">
              <p className="font-medium truncate">{a.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {a.creatorName} · {a.projectName ?? a.subjectType}
                {a.revisionNumber ? ` · rev ${a.revisionNumber}` : ""}
              </p>
            </div>
            <ApprovalStatusBadge status={a.status} />
          </button>
        </li>
      ))}
    </ul>
  );
}
