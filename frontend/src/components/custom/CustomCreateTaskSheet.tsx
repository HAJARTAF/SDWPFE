import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

function newSubtaskId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `st-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

type SubtaskDraft = { id: string; title: string };

const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
const STATUSES = [
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "review", label: "Review" },
  { value: "done", label: "Done" },
] as const;

function emptyForm(status: string) {
  return {
    title: "",
    description: "",
    priority: "medium" as (typeof PRIORITIES)[number],
    status,
    dueDate: "",
    labels: "",
    assigneeIds: [] as string[],
    subtasks: [] as SubtaskDraft[],
    isPersonal: false,
  };
}

export function CustomCreateTaskSheet({
  workspaceId,
  projectId,
  listId,
  columnName,
  defaultStatus,
  open,
  onOpenChange,
  onCreated,
}: {
  workspaceId: string;
  projectId: string;
  listId: string;
  columnName?: string;
  defaultStatus: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => emptyForm(defaultStatus));
  const [subtaskInput, setSubtaskInput] = useState("");

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => api.workspaces.listMembers(workspaceId),
    enabled: open,
  });
  const members = membersQuery.data?.members ?? [];

  useEffect(() => {
    if (open) setForm(emptyForm(defaultStatus));
  }, [open, defaultStatus]);

  function toggleAssignee(userId: string) {
    setForm((f) => ({
      ...f,
      assigneeIds: f.assigneeIds.includes(userId)
        ? f.assigneeIds.filter((id) => id !== userId)
        : [...f.assigneeIds, userId],
    }));
  }

  function addSubtask() {
    const title = subtaskInput.trim();
    if (!title) return;
    setForm((f) => ({
      ...f,
      subtasks: [...f.subtasks, { id: newSubtaskId(), title }],
    }));
    setSubtaskInput("");
  }

  function removeSubtask(id: string) {
    setForm((f) => ({ ...f, subtasks: f.subtasks.filter((s) => s.id !== id) }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Task title is required");
      return;
    }
    const labels = form.labels
      .split(",")
      .map((l) => l.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await api.customProductivity.createTask(workspaceId, {
        projectId,
        listId,
        title: form.title.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        labels,
        dueDate: form.dueDate || undefined,
        assigneeIds: form.assigneeIds,
        subtasks: form.subtasks.map((s) => ({ id: s.id, title: s.title, done: false })),
        isPersonal: form.isPersonal,
      });
      toast.success("Task created");
      void queryClient.invalidateQueries({
        queryKey: ["custom-productivity-board", workspaceId, projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ["custom-productivity-hub", workspaceId] });
      onOpenChange(false);
      onCreated?.();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not create task");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>New task</SheetTitle>
          <SheetDescription>
            {columnName
              ? `Adding to column “${columnName}”. Fill in details before saving.`
              : "Add a task with priority, due date, assignees, and checklist items."}
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ct-title">Title *</Label>
            <Input
              id="ct-title"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="What needs to be done?"
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ct-desc">Description</Label>
            <Textarea
              id="ct-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Acceptance criteria, links, context…"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select
                value={form.priority}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, priority: v as (typeof PRIORITIES)[number] }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p} className="capitalize">
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={form.status}
                onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}
              >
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
          </div>
          <div className="flex items-center gap-2">
            <input
              id="ct-personal"
              type="checkbox"
              checked={form.isPersonal}
              onChange={(e) => setForm((f) => ({ ...f, isPersonal: e.target.checked }))}
              className="h-4 w-4 rounded border border-input"
            />
            <Label htmlFor="ct-personal" className="font-normal">
              Personal task (only you and team leaders see it)
            </Label>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ct-due">Due date</Label>
            <Input
              id="ct-due"
              type="date"
              value={form.dueDate}
              onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ct-labels">Labels</Label>
            <Input
              id="ct-labels"
              value={form.labels}
              onChange={(e) => setForm((f) => ({ ...f, labels: e.target.value }))}
              placeholder="Design, Urgent, Client (comma-separated)"
            />
          </div>
          {members.length > 0 ? (
            <div className="space-y-2">
              <Label>Assignees</Label>
              <div className="max-h-36 space-y-2 overflow-y-auto rounded-md border border-border p-2">
                {members.map((m) => (
                  <label
                    key={m.user.id}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={form.assigneeIds.includes(m.user.id)}
                      onChange={() => toggleAssignee(m.user.id)}
                      className="rounded border-input"
                    />
                    <span>{m.user.name}</span>
                    <span className="text-xs text-muted-foreground">({m.workspaceRole})</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}
          <div className="space-y-2">
            <Label>Subtasks</Label>
            <div className="flex gap-2">
              <Input
                value={subtaskInput}
                onChange={(e) => setSubtaskInput(e.target.value)}
                placeholder="Add checklist item"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSubtask();
                  }
                }}
              />
              <Button type="button" variant="secondary" size="icon" onClick={addSubtask}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {form.subtasks.length > 0 ? (
              <ul className="space-y-1">
                {form.subtasks.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between rounded-md bg-muted/40 px-2 py-1.5 text-sm"
                  >
                    <span>{s.title}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => removeSubtask(s.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={saving || !form.title.trim()}>
              {saving ? "Saving…" : "Create task"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
