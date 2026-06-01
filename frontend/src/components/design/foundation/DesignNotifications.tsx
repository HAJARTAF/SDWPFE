import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useDesignNotifications,
  useDesignFoundationMutations,
} from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignNotifications({ workspaceId }: { workspaceId?: string }) {
  const { data, isLoading, isError, error } = useDesignNotifications(workspaceId);
  const mutations = useDesignFoundationMutations(workspaceId ?? "");

  if (!workspaceId) return <DesignEmpty title="No workspace selected" />;
  if (isLoading) return <DesignLoading />;
  if (isError) return <DesignError message={error?.message ?? "Failed to load notifications"} />;

  const items = data?.notifications ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Notifications</h1>
        <Button
          variant="outline"
          size="sm"
          onClick={() => mutations.markAllNotificationsRead.mutate()}
          disabled={mutations.markAllNotificationsRead.isPending}
        >
          Mark all read
        </Button>
      </div>

      {items.length === 0 ? (
        <DesignEmpty title="No notifications" />
      ) : (
        <div className="grid gap-2">
          {items.map((n) => (
            <Panel key={n.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{n.title}</p>
                  <p className="text-sm text-muted-foreground">{n.message ?? n.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {n.createdAt ? new Date(n.createdAt).toLocaleString() : ""}
                  </p>
                </div>
                {!n.read ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => mutations.markNotificationRead.mutate(n.id)}
                  >
                    Mark read
                  </Button>
                ) : (
                  <Badge variant="outline">Read</Badge>
                )}
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
