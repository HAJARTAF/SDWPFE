import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";

export function PmDeliverableReview({ workspaceId }: { workspaceId?: string }) {
  const q = useQuery({
    queryKey: ["pending-deliverables", workspaceId],
    queryFn: () => api.designApprovals.pendingDeliverables(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const items = q.data?.deliverables ?? [];

  return (
    <div className="space-y-2">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No deliverables awaiting validation.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((d) => (
            <li key={d.id} className="flex justify-between rounded-lg border px-3 py-2 text-sm">
              <span className="font-medium">{d.title}</span>
              <Badge variant="secondary">{d.approvalStatus}</Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
