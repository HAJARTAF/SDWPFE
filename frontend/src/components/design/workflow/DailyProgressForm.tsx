import { useState } from "react";
import { api, type DesignProject, type DesignTask } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

const STATUSES = [
  { value: "started", label: "Started" },
  { value: "in_progress", label: "In progress" },
  { value: "waiting_review", label: "Waiting review" },
  { value: "blocked", label: "Blocked" },
  { value: "completed", label: "Completed" },
] as const;

export function DailyProgressForm({
  workspaceId,
  projects = [],
  tasks = [],
  onSaved,
}: {
  workspaceId: string;
  projects?: DesignProject[];
  tasks?: DesignTask[];
  onSaved?: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [progress, setProgress] = useState("0");
  const [status, setStatus] = useState<string>("in_progress");
  const [workedHours, setWorkedHours] = useState("");
  const [blockers, setBlockers] = useState("");
  const [notes, setNotes] = useState("");

  const projectTasks = tasks.filter((t) => !projectId || t.projectId === projectId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    setSaving(true);
    try {
      await api.designWorkflow.createDailyReport(workspaceId, {
        title: title.trim(),
        description,
        projectId: projectId || undefined,
        taskId: taskId || undefined,
        progress: Number(progress) || 0,
        status,
        workedHours: Number(workedHours) || 0,
        blockers,
        notes,
        workDate: new Date().toISOString(),
      });
      toast.success("Daily progress saved");
      setTitle("");
      setDescription("");
      setBlockers("");
      setNotes("");
      setProgress("0");
      onSaved?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-4">
      <div>
        <h3 className="font-semibold">Today&apos;s progress</h3>
        <p className="text-sm text-muted-foreground">
          Log work, blockers, and completion for your PM.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="wf-title">Title</Label>
        <Input
          id="wf-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What did you work on today?"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Project</Label>
          <Select
            value={projectId || "_none"}
            onValueChange={(v) => setProjectId(v === "_none" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Optional" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_none">—</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Linked task</Label>
          <Select
            value={taskId || "_none"}
            onValueChange={(v) => setTaskId(v === "_none" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Optional" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_none">—</SelectItem>
              {projectTasks.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label>Description</Label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="Details, deliverables, links…"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-2">
          <Label>Progress %</Label>
          <Input
            type="number"
            min={0}
            max={100}
            value={progress}
            onChange={(e) => setProgress(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label>Status</Label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Hours worked</Label>
          <Input
            type="number"
            min={0}
            step={0.25}
            value={workedHours}
            onChange={(e) => setWorkedHours(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Blockers</Label>
        <Textarea value={blockers} onChange={(e) => setBlockers(e.target.value)} rows={2} />
      </div>
      <div className="space-y-2">
        <Label>Notes</Label>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      </div>
      <Button type="submit" disabled={saving}>
        {saving ? "Saving…" : "Submit daily report"}
      </Button>
    </form>
  );
}
