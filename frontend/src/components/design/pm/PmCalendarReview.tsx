import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isSameDay } from "date-fns";
import { api } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { toast } from "sonner";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";

export function PmCalendarReview({ workspaceId }: { workspaceId?: string }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Date>(new Date());
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  const reviewQuery = useQuery({
    queryKey: ["pm-calendar-review", workspaceId],
    queryFn: () => api.designPm.getCalendarReview(workspaceId!),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const data = reviewQuery.data;
  const isOffline = reviewQuery.isError;

  const dayItems = [
    ...(data?.events ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      at: e.startAt,
      kind: "event" as const,
    })),
    ...(data?.posts ?? []).map((p) => ({
      id: p.id,
      title: p.title ?? "Scheduled post",
      at: p.scheduledAt ?? "",
      kind: "post" as const,
    })),
  ].filter((i) => i.at && isSameDay(new Date(i.at), selected));

  async function submitComment() {
    if (!workspaceId || !comment.trim()) return;
    setSaving(true);
    try {
      await api.designPm.postCalendarComment(workspaceId, {
        body: comment.trim(),
        projectId: data?.projects[0]?.id,
      });
      toast.success("Review comment saved");
      setComment("");
      await queryClient.invalidateQueries({ queryKey: ["pm-calendar-review", workspaceId] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save comment");
    } finally {
      setSaving(false);
    }
  }

  if (reviewQuery.isLoading) return <PmLoading />;

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <div>
        <h1 className="text-2xl font-semibold">Calendar review</h1>
        <p className="text-sm text-muted-foreground">
          Review marketing campaigns, social schedules, deadlines, and add threaded feedback.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Panel className="p-2">
          <Calendar mode="single" selected={selected} onSelect={(d) => d && setSelected(d)} />
        </Panel>
        <div className="space-y-4">
          <Panel title={format(selected, "MMMM d, yyyy")} subtitle="Events & scheduled content">
            {dayItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nothing scheduled this day.
              </p>
            ) : (
              <ul className="space-y-2">
                {dayItems.map((item) => (
                  <li
                    key={`${item.kind}-${item.id}`}
                    className="rounded-lg border px-3 py-2 text-sm"
                  >
                    <span className="text-xs uppercase text-muted-foreground">{item.kind}</span>
                    <p className="font-medium">{item.title}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Review comments" subtitle={`${data?.comments.length ?? 0} on record`}>
            <ul className="mb-4 max-h-48 space-y-2 overflow-y-auto text-sm">
              {(data?.comments ?? []).map((c) => (
                <li key={c.id} className="rounded border px-2 py-1.5">
                  <p>{c.body}</p>
                  <span className="text-xs text-muted-foreground">
                    {c.status ?? "open"}
                    {c.createdAt ? ` · ${new Date(c.createdAt).toLocaleString()}` : ""}
                  </span>
                </li>
              ))}
            </ul>
            {!isOffline && (
              <>
                <Textarea
                  placeholder="Add review note for the team…"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
                <Button
                  className="mt-2"
                  size="sm"
                  disabled={saving}
                  onClick={() => void submitComment()}
                >
                  {saving ? "Saving…" : "Add comment"}
                </Button>
              </>
            )}
          </Panel>
        </div>
      </div>
    </PmPage>
  );
}
