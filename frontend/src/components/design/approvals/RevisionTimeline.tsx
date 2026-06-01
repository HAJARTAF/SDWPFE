import { format } from "date-fns";
import type { DesignApprovalItem } from "@/lib/api";

export function RevisionTimeline({ approval }: { approval: DesignApprovalItem }) {
  const history = approval.approvalHistory ?? [];
  if (history.length === 0) {
    return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  }
  return (
    <ul className="space-y-3 border-l-2 border-border pl-4">
      {history.map((h, i) => (
        <li key={i} className="relative text-sm">
          <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[var(--sector-primary)]" />
          <p className="font-medium capitalize">{h.action?.replace(/_/g, " ")}</p>
          {h.fromStatus && h.toStatus ? (
            <p className="text-xs text-muted-foreground">
              {h.fromStatus} → {h.toStatus}
            </p>
          ) : null}
          {h.note ? <p className="text-muted-foreground">{h.note}</p> : null}
          {h.at ? (
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {format(new Date(h.at), "MMM d, yyyy HH:mm")}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
