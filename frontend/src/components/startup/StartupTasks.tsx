import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiClientError, type StartupProject, type StartupTask } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";
import { StartupProjectMeta } from "./StartupProjectBar";
import type { StartupPersona } from "@/modules/startup/startupRoles";

type AssigneeOption = { id: string; name: string; email: string };

const PRIORITIES = ["low", "medium", "high", "critical"] as const;
const STATUSES = ["backlog", "todo", "in_progress", "testing", "done"] as const;
const TASK_TYPES = ["feature", "bugfix", "chore", "spike", "qa", "devops"] as const;

function statusLabel(status: string) {
  return status.replace(/_/g, " ");
}

function entityId(row: { id?: string; _id?: string }) {
  return row.id ?? (row._id != null ? String(row._id) : "");
}

function normalizeProject(p: StartupProject & { _id?: string }): StartupProject {
  return { ...p, id: entityId(p) };
}

function assigneeLabel(task: StartupTask, roster: Map<string, AssigneeOption>) {
  if (task.assignee?.name) return task.assignee.name;
  if (task.assignedTo && roster.has(task.assignedTo)) {
    return roster.get(task.assignedTo)!.name;
  }
  if (task.assignedTo) return "Assigned";
  return "Unassigned";
}

export function StartupTasks({
  workspaceId,
  persona,
}: {
  workspaceId: string;
  persona: StartupPersona;
}) {
  const canAssign = persona === "product_manager" || persona === "founder";
  const { activeProjectId, projects: contextProjects, refreshProjects } = useStartupProject();
  const [tasks, setTasks] = useState<StartupTask[]>([]);
  const [projects, setProjects] = useState<StartupProject[]>([]);
  const [assignees, setAssignees] = useState<AssigneeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [priority, setPriority] = useState<string>("medium");
  const [status, setStatus] = useState<string>("todo");
  const [taskType, setTaskType] = useState<string>("feature");

  const roster = useMemo(
    () => new Map(assignees.map((a) => [a.id, a])),
    [assignees],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (activeProjectId) params.projectId = activeProjectId;
      const requests = [
        api.startup.listTasks(workspaceId, Object.keys(params).length ? params : undefined),
        api.startup.listProjects(workspaceId),
      ] as const;
      if (canAssign) {
        const [t, p, m] = await Promise.all([
          ...requests,
          api.workspaces.listMembers(workspaceId, "member"),
        ]);
        const normalizedProjects = p.projects.map(normalizeProject);
        const roster = m.members
          .map((row) => {
            const user = row.user as { id?: string; _id?: string; name: string; email: string };
            const id = entityId(user);
            if (!id) return null;
            return { id, name: user.name, email: user.email };
          })
          .filter((x): x is AssigneeOption => x !== null);
        setTasks(t.tasks);
        setProjects(normalizedProjects);
        setAssignees(roster);
        const defaultProject =
          activeProjectId || normalizedProjects[0]?.id || "";
        setProjectId((prev) => activeProjectId || prev || defaultProject);
        setAssignedTo((prev) => prev || roster[0]?.id || "");
      } else {
        const [t, p] = await Promise.all(requests);
        const normalizedProjects = p.projects.map(normalizeProject);
        setTasks(t.tasks);
        setProjects(normalizedProjects);
        setProjectId((prev) => activeProjectId || prev || normalizedProjects[0]?.id || "");
      }
      void refreshProjects();
    } finally {
      setLoading(false);
    }
  }, [workspaceId, persona, canAssign, activeProjectId, refreshProjects]);

  useEffect(() => {
    if (activeProjectId) setProjectId(activeProjectId);
    else if (contextProjects[0]?.id) setProjectId((prev) => prev || contextProjects[0].id);
  }, [activeProjectId, contextProjects]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!title.trim()) {
      setFormError("Enter a task title.");
      return;
    }
    if (!projectId) {
      setFormError("Select a project first (create one under Projects if needed).");
      return;
    }
    if (canAssign && !assignedTo) {
      setFormError("Select a developer or tech lead to assign this task.");
      return;
    }

    setSaving(true);
    try {
      await api.startup.createTask(workspaceId, {
        title: title.trim(),
        description: description.trim(),
        projectId: activeProjectId || projectId,
        assignedTo: canAssign ? assignedTo : undefined,
        priority,
        status,
        taskType,
      });
      setTitle("");
      setDescription("");
      setFormSuccess("Task assigned successfully.");
      await load();
    } catch (err) {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not create task.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function patchTask(taskId: string, body: Record<string, unknown>) {
    setSaving(true);
    try {
      await api.startup.updateTask(workspaceId, taskId, body);
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Tasks"
        title={persona === "developer" ? "My tasks" : "All tasks"}
        description={
          canAssign
            ? "Create work and assign it to developers and tech leads on your team."
            : persona === "developer"
              ? "All tasks on projects your PM assigned you to. Use My projects for the full brief, links, and milestones."
              : "Assigned work with priorities and status."
        }
      />

      {canAssign ? (
        projects.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted-foreground">
              Create a project first, then you can assign tasks to your developers.
            </p>
          </Panel>
        ) : assignees.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted-foreground">
              Invite a <strong>Developer / Tech Lead</strong> to this workspace (max 4 members)
              before assigning tasks.
            </p>
          </Panel>
        ) : (
          <Panel title="Assign new task">
            {formError ? (
              <p className="mb-3 text-sm text-destructive" role="alert">
                {formError}
              </p>
            ) : null}
            {formSuccess ? (
              <p className="mb-3 text-sm text-emerald-600 dark:text-emerald-400" role="status">
                {formSuccess}
              </p>
            ) : null}
            <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-2 sm:col-span-2 lg:col-span-3">
                <Label htmlFor="task-title">Title</Label>
                <Input
                  id="task-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Implement checkout API"
                  required
                />
              </div>
              <div className="space-y-2 sm:col-span-2 lg:col-span-3">
                <Label htmlFor="task-description">Details</Label>
                <Textarea
                  id="task-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Acceptance criteria, links, context, or notes for the assignee…"
                  rows={4}
                />
              </div>
              {!activeProjectId ? (
                <div className="space-y-2">
                  <Label htmlFor="task-project">Project</Label>
                  <select
                    id="task-project"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    required
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div className="space-y-2">
                <Label htmlFor="task-assignee">Assign to</Label>
                <select
                  id="task-assignee"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  required
                >
                  {assignees.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} · Developer / Tech Lead
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="task-priority">Priority</Label>
                <select
                  id="task-priority"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="task-status">Status</Label>
                <select
                  id="task-status"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {statusLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="task-type">Type</Label>
                <select
                  id="task-type"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value)}
                >
                  {TASK_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end sm:col-span-2 lg:col-span-3">
                <Button
                  type="submit"
                  disabled={saving || !title.trim() || !projectId || (canAssign && !assignedTo)}
                >
                  {saving ? "Saving…" : "Assign task"}
                </Button>
              </div>
            </form>
          </Panel>
        )
      ) : null}

      {tasks.length === 0 ? (
        <StartupEmpty
          message={
            persona === "developer"
              ? "No tasks assigned to you yet."
              : "No tasks yet. Use the form above to assign work."
          }
        />
      ) : (
        <ul className="space-y-2">
          {tasks.map((t) => (
            <Panel key={t.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t.title}</p>
                  <StartupProjectMeta projectId={t.projectId} className="mt-1" />
                  {t.description ? (
                    <p className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap line-clamp-4">
                      {t.description}
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.priority ?? "medium"} · {t.taskType ?? "feature"} ·{" "}
                    {statusLabel(t.status)}
                  </p>
                  {!canAssign ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Assigned to: {assigneeLabel(t, roster)}
                    </p>
                  ) : null}
                </div>
                {canAssign ? (
                  <div className="flex flex-wrap gap-2 sm:w-auto sm:min-w-[280px]">
                    <select
                      className="h-9 min-w-[140px] flex-1 rounded-md border border-input bg-background px-2 text-sm"
                      value={t.assignedTo ?? ""}
                      disabled={saving}
                      onChange={(e) =>
                        void patchTask(t.id, {
                          assignedTo: e.target.value || null,
                        })
                      }
                      aria-label="Reassign task"
                    >
                      <option value="">Unassigned</option>
                      {assignees.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                    <select
                      className="h-9 min-w-[120px] rounded-md border border-input bg-background px-2 text-sm"
                      value={t.status}
                      disabled={saving}
                      onChange={(e) => void patchTask(t.id, { status: e.target.value })}
                      aria-label="Task status"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {statusLabel(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <span className="text-xs capitalize text-muted-foreground">
                    {statusLabel(t.status)}
                  </span>
                )}
              </div>
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
