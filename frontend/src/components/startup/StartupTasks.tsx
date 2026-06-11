import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiClientError, type StartupProject, type StartupTask } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";
import type { StartupPersona } from "@/modules/startup/startupRoles";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  statusLabel,
  type TaskStatus,
} from "@/modules/startup/taskConstants";
import { useAuth } from "@/lib/auth";
import { notify, formatErrorMessage } from "@/lib/feedback";
import { StartupTaskKanban } from "./StartupTaskKanban";

type AssigneeOption = { id: string; name: string; email: string };

function entityId(row: { id?: string; _id?: string }) {
  return row.id ?? (row._id != null ? String(row._id) : "");
}

function normalizeProject(p: StartupProject & { _id?: string }): StartupProject {
  return { ...p, id: entityId(p) };
}

export function StartupTasks({
  workspaceId,
  persona,
}: {
  workspaceId: string;
  persona: StartupPersona;
}) {
  const { user } = useAuth();
  const canAssign = persona === "team_leader" || persona === "admin_tenant";
  const { activeProjectId, projects: contextProjects, refreshProjects } = useStartupProject();
  const [tasks, setTasks] = useState<StartupTask[]>([]);
  const [projects, setProjects] = useState<StartupProject[]>([]);
  const [assignees, setAssignees] = useState<AssigneeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [view, setView] = useState<"kanban" | "list">("kanban");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [priority, setPriority] = useState<string>("medium");
  const [status, setStatus] = useState<string>("todo");
  const [taskType, setTaskType] = useState<string>("feature");

  const canDragTask = useCallback(
    (task: StartupTask) => {
      if (canAssign) return true;
      if (!user?.id) return false;
      return task.assignedTo === user.id || task.assignee?.id === user.id;
    },
    [canAssign, user?.id],
  );

  const canCommentOnTask = useCallback(
    (task: StartupTask) => {
      if (canAssign) return true;
      if (!user?.id) return false;
      return task.assignedTo === user.id || task.assignee?.id === user.id;
    },
    [canAssign, user?.id],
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
            const u = row.user as { id?: string; _id?: string; name: string; email: string };
            const id = entityId(u);
            if (!id) return null;
            return { id, name: u.name, email: u.email };
          })
          .filter((x): x is AssigneeOption => x !== null);
        setTasks(t.tasks);
        setProjects(normalizedProjects);
        setAssignees(roster);
        const defaultProject = activeProjectId || normalizedProjects[0]?.id || "";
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
  }, [workspaceId, canAssign, activeProjectId, refreshProjects]);

  useEffect(() => {
    if (activeProjectId) setProjectId(activeProjectId);
    else if (contextProjects[0]?.id) setProjectId((prev) => prev || contextProjects[0].id);
  }, [activeProjectId, contextProjects]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId],
  );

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

  async function moveTask(taskId: string, nextStatus: TaskStatus) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === nextStatus) return;
    if (!canDragTask(task)) {
      notify.warning("You can only move tasks assigned to you");
      return;
    }
    setSaving(true);
    try {
      const { task: updated } = await api.startup.updateTask(workspaceId, taskId, {
        status: nextStatus,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      notify.success(`Moved to ${statusLabel(nextStatus)}`);
    } catch (err) {
      notify.error(formatErrorMessage(err, "Could not update task"));
      await load();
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

  async function addComment(taskId: string, body: string) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || !canCommentOnTask(task)) {
      notify.warning("You can only comment on tasks assigned to you");
      return;
    }
    try {
      const { task: updated } = await api.startup.addTaskComment(workspaceId, taskId, { body });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      notify.success("Comment posted");
    } catch (err) {
      notify.error(formatErrorMessage(err, "Could not post comment"));
      throw err;
    }
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Tasks"
        title={persona === "member" ? "My tasks" : "All tasks"}
        description={
          canAssign
            ? "Assign work to your team and track progress on the Kanban board."
            : persona === "member"
              ? "Move your tasks across To do, In progress, and Finished. Updates sync to sprints and roadmap KPIs."
              : "Assigned work with priorities and status."
        }
      />

      {tasks.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={view === "kanban" ? "default" : "outline"}
            onClick={() => setView("kanban")}
          >
            Kanban board
          </Button>
          {canAssign ? (
            <Button
              type="button"
              size="sm"
              variant={view === "list" ? "default" : "outline"}
              onClick={() => setView("list")}
            >
              List & assign
            </Button>
          ) : null}
        </div>
      ) : null}

      {canAssign && view === "list" ? (
        projects.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted-foreground">
              Create a project first, then you can assign tasks to your developers.
            </p>
          </Panel>
        ) : assignees.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted-foreground">
              Invite a <strong>Developer / Tech Lead</strong> to this workspace before assigning
              tasks.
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
                  placeholder="Acceptance criteria, links, context…"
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
                      {a.name}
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
                  {TASK_PRIORITIES.map((p) => (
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
                  {TASK_STATUSES.map((s) => (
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
                <Button type="submit" disabled={saving || !title.trim() || !projectId || !assignedTo}>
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
            persona === "member"
              ? "No tasks assigned to you yet."
              : "No tasks yet. Switch to List & assign to create work."
          }
        />
      ) : view === "kanban" || !canAssign ? (
        <Panel title="Project Kanban">
          <StartupTaskKanban
            tasks={tasks}
            saving={saving}
            canDragTask={canDragTask}
            canCommentOnTask={canCommentOnTask}
            selectedTaskId={selectedTaskId}
            onSelectTask={setSelectedTaskId}
            onMoveTask={(taskId, nextStatus) => void moveTask(taskId, nextStatus)}
            onAddComment={addComment}
          />
        </Panel>
      ) : (
        <ul className="space-y-2">
          {tasks.map((t) => (
            <Panel key={t.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t.title}</p>
                  {t.description ? (
                    <p className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap line-clamp-4">
                      {t.description}
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-muted-foreground capitalize">
                    {t.priority ?? "medium"} · {t.taskType ?? "feature"} · {statusLabel(t.status)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 sm:min-w-[280px]">
                  <select
                    className="h-9 min-w-[140px] flex-1 rounded-md border border-input bg-background px-2 text-sm"
                    value={t.assignedTo ?? ""}
                    disabled={saving}
                    onChange={(e) =>
                      void patchTask(t.id, { assignedTo: e.target.value || null })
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
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
