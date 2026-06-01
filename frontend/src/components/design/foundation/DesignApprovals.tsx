import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useDesignApprovals,
  useDesignFoundationMutations,
} from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignApprovals({ workspaceId }: { workspaceId?: string }) {
  const { data, isLoading, isError, error } = useDesignApprovals(workspaceId);
  const mutations = useDesignFoundationMutations(workspaceId ?? "");

  if (!workspaceId) return <DesignEmpty title="No workspace selected" />;
  if (isLoading) return <DesignLoading />;
  if (isError) return <DesignError message={error?.message ?? "Failed to load approvals"} />;

  const approvals = data?.approvals ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Approvals</h1>
      {approvals.length === 0 ? (
        <DesignEmpty title="No pending approvals" description="Request approval from a task when ready." />
      ) : (
        <div className="grid gap-3">
          {approvals.map((a) => (
            <Panel key={a.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">{a.approvalType ?? "internal"}</p>
                  <Badge className="mt-2" variant="secondary">
                    {a.status}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => mutations.approve.mutate({ approvalId: a.id })}
                    disabled={mutations.approve.isPending}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      mutations.requestChanges.mutate({
                        approvalId: a.id,
                        body: { reviewComment: "Changes requested" },
                      })
                    }
                  >
                    Request changes
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() =>
                      mutations.reject.mutate({
                        approvalId: a.id,
                        body: { reviewComment: "Rejected" },
                      })
                    }
                  >
                    Reject
                  </Button>
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
