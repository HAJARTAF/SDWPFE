import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plus } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { toast } from "sonner";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { customSectorWriteAllowed } from "@/modules/custom/customWriteAccess";

export function CustomDailyLog({
  workspaceId,
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const queryClient = useQueryClient();
  const { hub } = useCustomProductivity(workspaceId);
  const canAddLog = customSectorWriteAllowed(workspaceContext, previewRole, "tasksWrite");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [logDate, setLogDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [timeSpent, setTimeSpent] = useState("60");
  const [completion, setCompletion] = useState("0");
  const [blockers, setBlockers] = useState("");
  const [notes, setNotes] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [projectId, setProjectId] = useState("");
  const [saving, setSaving] = useState(false);

  const logsQuery = useQuery({
    queryKey: ["custom-daily-logs", workspaceId],
    queryFn: () => api.customProductivity.listDailyLogs(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const logs = logsQuery.data?.logs ?? [];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || !title.trim()) {
      toast.error("Title is required");
      return;
    }
    setSaving(true);
    try {
      await api.customProductivity.createDailyLog(workspaceId, {
        title: title.trim(),
        description,
        logDate,
        timeSpentMinutes: Number(timeSpent) || 0,
        completionPercentage: Number(completion) || 0,
        blockers,
        notes,
        projectId: projectId || undefined,
        links: linkUrl.trim() ? [{ title: "Link", url: linkUrl.trim() }] : [],
        requestApproval: true,
      });
      toast.success("Daily log saved");
      setOpen(false);
      setTitle("");
      setDescription("");
      setBlockers("");
      setNotes("");
      setLinkUrl("");
      void queryClient.invalidateQueries({ queryKey: ["custom-daily-logs", workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ["custom-hub", workspaceId] });
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detailMsg =
          err.details && typeof err.details === "object"
            ? Object.values(err.details as Record<string, string>)
                .filter(Boolean)
                .join(" · ")
            : "";
        toast.error(detailMsg || err.message);
      } else {
        toast.error("Could not save log");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Daily work log</h1>
          <p className="text-sm text-muted-foreground">
            Record what you worked on — your team lead sees updates in real time.
          </p>
        </div>
        {workspaceId && canAddLog ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Add entry
          </Button>
        ) : null}
      </div>

      <Panel title="Your logs" subtitle={`${logs.length} entries`}>
        {logs.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No daily logs yet. Add your first entry to track productivity.
          </p>
        ) : (
          <ul className="space-y-3">
            {logs.map((log) => (
              <li key={log.id} className="rounded-lg border border-border/60 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-medium">{log.title}</p>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(log.logDate), "MMM d, yyyy")}
                  </span>
                </div>
                {log.description ? (
                  <p className="mt-1 text-sm text-muted-foreground">{log.description}</p>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                  {log.timeSpentMinutes ? <span>{log.timeSpentMinutes} min</span> : null}
                  {log.completionPercentage != null ? (
                    <span>{log.completionPercentage}% complete</span>
                  ) : null}
                  {log.status ? <span className="capitalize">{log.status}</span> : null}
                  {log.approvalStatus && log.approvalStatus !== "none" ? (
                    <span className="text-primary">Approval: {log.approvalStatus}</span>
                  ) : null}
                </div>
                {log.blockers ? (
                  <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                    Blocker: {log.blockers}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          <form onSubmit={handleSubmit}>
            <SheetHeader>
              <SheetTitle>Log today&apos;s work</SheetTitle>
            </SheetHeader>
            <div className="mt-6 space-y-4">
              <div className="space-y-1">
                <Label htmlFor="log-title">Title</Label>
                <Input
                  id="log-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="What did you accomplish?"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-date">Date</Label>
                <Input
                  id="log-date"
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-project">Project (optional)</Label>
                <select
                  id="log-project"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                >
                  <option value="">No project</option>
                  {hub.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-desc">Description</Label>
                <Textarea
                  id="log-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="log-time">Time spent (min)</Label>
                  <Input
                    id="log-time"
                    type="number"
                    min={0}
                    value={timeSpent}
                    onChange={(e) => setTimeSpent(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="log-pct">Completion %</Label>
                  <Input
                    id="log-pct"
                    type="number"
                    min={0}
                    max={100}
                    value={completion}
                    onChange={(e) => setCompletion(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-blockers">Blockers</Label>
                <Input
                  id="log-blockers"
                  value={blockers}
                  onChange={(e) => setBlockers(e.target.value)}
                  placeholder="Waiting for feedback, etc."
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-link">Link (Figma, Drive, GitHub…)</Label>
                <Input
                  id="log-link"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-notes">Notes</Label>
                <Textarea
                  id="log-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                />
              </div>
            </div>
            <SheetFooter className="mt-6">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save & request review"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
