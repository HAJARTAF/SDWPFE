import { useMutation } from "@tanstack/react-query";
import { ShieldCheck, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/dashboard/widgets";
import { api, type GraphicDesignerHub } from "@/lib/api";
import { toast } from "sonner";
import { useState } from "react";

export function GdApprovals({
  hub,
  workspaceId,
  isOffline,
  onRefresh,
}: {
  hub: GraphicDesignerHub;
  workspaceId?: string;
  isOffline: boolean;
  onRefresh: () => void;
}) {
  const [title, setTitle] = useState("");
  const [reviewer, setReviewer] = useState("creative_manager");
  const [taskId, setTaskId] = useState("");

  const submit = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.graphicDesigner.submitApproval(workspaceId!, body),
    onSuccess: () => {
      toast.success("Submitted for approval");
      setTitle("");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const statusStyle: Record<string, string> = {
    pending: "bg-amber-500/15 text-amber-800",
    approved: "bg-emerald-500/15 text-emerald-800",
    rejected: "bg-red-500/15 text-red-800",
    revision_needed: "bg-orange-500/15 text-orange-800",
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="text-2xl font-semibold">Approvals & Validation</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Submit work → Social Media / Marketing review → revision or final approval.
        </p>
      </div>

      <Panel title="Submit for approval" subtitle="Designer upload → team review">
        <div className="grid gap-3 max-w-lg">
          <Input
            placeholder="Deliverable title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Select value={reviewer} onValueChange={setReviewer}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="creative_manager">Creative Manager</SelectItem>
              <SelectItem value="marketing">Marketing Manager</SelectItem>
              <SelectItem value="team_leader">Team Leader</SelectItem>
              <SelectItem value="client">Client</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={taskId || "_none"}
            onValueChange={(v) => setTaskId(v === "_none" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Link task" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_none">No task</SelectItem>
              {hub.tasks.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            disabled={isOffline || !title.trim()}
            onClick={() =>
              submit.mutate({
                title,
                reviewerRole: reviewer,
                taskId: taskId || undefined,
                projectId: hub.projects[0]?.id,
              })
            }
          >
            <Send className="h-4 w-4 mr-2" /> Submit
          </Button>
        </div>
      </Panel>

      <Panel title="Approval pipeline" subtitle={`${hub.approvals.length} items`}>
        <div className="space-y-3">
          {hub.approvals.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-4"
            >
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 text-[var(--sector-primary)]" />
                <div>
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">
                    → {a.reviewerRole?.replace("_", " ")} · {a.submittedByName ?? "You"}
                  </p>
                </div>
              </div>
              <Badge
                variant="outline"
                className={`border-0 capitalize ${statusStyle[a.status] ?? ""}`}
              >
                {a.status?.replace(/_/g, " ")}
              </Badge>
            </div>
          ))}
          {!hub.approvals.length && (
            <p className="text-sm text-muted-foreground text-center py-8">No approvals yet.</p>
          )}
        </div>
      </Panel>
    </div>
  );
}
