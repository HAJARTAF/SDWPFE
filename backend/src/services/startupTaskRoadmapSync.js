import mongoose from "mongoose";
import { Roadmap } from "../models/Roadmap.js";
import { StartupTask } from "../models/StartupTask.js";
import { emitRoadmapEvent } from "./roadmapBroadcast.js";
import { syncProjectKpis } from "./startupSyncService.js";

const TASKS_PHASE_NAME = "Tasks";

export function taskStatusToRoadmapStatus(status) {
  switch (status) {
    case "in_progress":
    case "testing":
      return "in_progress";
    case "done":
      return "completed";
    case "backlog":
    case "todo":
    default:
      return "not_started";
  }
}

export function roadmapStatusToTaskStatus(status) {
  switch (status) {
    case "in_progress":
      return "in_progress";
    case "completed":
      return "done";
    case "not_started":
    default:
      return "todo";
  }
}

function scope(tenantId, workspaceId) {
  return {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    workspaceId: new mongoose.Types.ObjectId(workspaceId),
  };
}

function findLinkedItem(roadmap, taskId) {
  if (!roadmap) return null;
  for (const phase of roadmap.phases) {
    const item = phase.items.find(
      (i) => i.startupTaskId && String(i.startupTaskId) === String(taskId),
    );
    if (item) return { phase, item };
  }
  return null;
}

async function broadcastRoadmap(workspaceId, roadmap) {
  const { enrichRoadmap } = await import("./roadmapService.js");
  const payload = await enrichRoadmap(roadmap);
  emitRoadmapEvent(String(workspaceId), "roadmap:item:updated", { roadmap: payload });
}

export async function ensureProjectRoadmap({ tenantId, workspaceId, projectId, createdBy }) {
  let roadmap = await Roadmap.findOne({
    ...scope(tenantId, workspaceId),
    projectId: new mongoose.Types.ObjectId(projectId),
  });

  if (!roadmap) {
    roadmap = await Roadmap.create({
      ...scope(tenantId, workspaceId),
      projectId,
      title: "Product roadmap",
      description: "Phases and milestones — project tasks sync here automatically.",
      createdBy,
      phases: [
        {
          name: TASKS_PHASE_NAME,
          order: 0,
          status: "in_progress",
          items: [],
        },
      ],
    });
    return roadmap;
  }

  if (!roadmap.phases.length) {
    roadmap.phases.push({
      name: TASKS_PHASE_NAME,
      order: 0,
      status: "in_progress",
      items: [],
    });
    await roadmap.save();
  }

  return roadmap;
}

function resolveTasksPhase(roadmap) {
  return (
    roadmap.phases.find((p) => p.name === TASKS_PHASE_NAME) ??
    roadmap.phases.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0]
  );
}

/** Push a startup task onto the project roadmap (create or update linked item). */
export async function syncStartupTaskToRoadmap(task, actorId) {
  if (!task?.projectId) return;

  const tenantId = task.tenantId ?? task.tenant;
  const workspaceId = task.workspaceId ?? task.workspace;
  const taskId = task._id ?? task.id;
  if (!tenantId || !workspaceId || !taskId) return;

  let roadmap = await Roadmap.findOne({
    ...scope(tenantId, workspaceId),
    projectId: new mongoose.Types.ObjectId(task.projectId),
  });

  const linked = findLinkedItem(roadmap, taskId);
  const status = taskStatusToRoadmapStatus(task.status);
  const assignedTo = task.assignedTo?._id ?? task.assignedTo ?? null;

  if (linked) {
    linked.item.title = task.title;
    linked.item.description = task.description ?? "";
    linked.item.status = status;
    linked.item.assignedTo = assignedTo || null;
    linked.item.dueDate = task.dueDate ?? null;
    linked.item.type = "task";
    if (!linked.item.startupTaskId) linked.item.startupTaskId = taskId;
  } else {
    roadmap = await ensureProjectRoadmap({
      tenantId,
      workspaceId,
      projectId: task.projectId,
      createdBy: actorId ?? task.createdBy,
    });
    const phase = resolveTasksPhase(roadmap);
    if (!phase) throw new Error("Roadmap has no phase for tasks");

    phase.items.push({
      title: task.title,
      description: task.description ?? "",
      type: "task",
      status,
      assignedTo: assignedTo || null,
      createdBy: actorId ?? task.createdBy,
      dueDate: task.dueDate ?? null,
      startupTaskId: taskId,
      comments: [],
      activityLog: [],
    });
  }

  await roadmap.save();
  await broadcastRoadmap(workspaceId, roadmap);
}

/** Sync roadmap item changes back to the linked startup task. */
export async function syncRoadmapItemToStartupTask(item, tenantId, workspaceId) {
  if (!item?.startupTaskId) return;

  const task = await StartupTask.findOne({
    _id: item.startupTaskId,
    ...scope(tenantId, workspaceId),
  });
  if (!task) return;

  const nextStatus = roadmapStatusToTaskStatus(item.status);
  let changed = false;

  if (task.title !== item.title) {
    task.title = item.title;
    changed = true;
  }
  if ((task.description ?? "") !== (item.description ?? "")) {
    task.description = item.description ?? "";
    changed = true;
  }
  if (task.status !== nextStatus) {
    task.status = nextStatus;
    changed = true;
  }
  const itemAssignee = item.assignedTo ? String(item.assignedTo) : null;
  const taskAssignee = task.assignedTo ? String(task.assignedTo) : null;
  if (itemAssignee !== taskAssignee) {
    task.assignedTo = item.assignedTo || undefined;
    changed = true;
  }
  const itemDue = item.dueDate ? new Date(item.dueDate).getTime() : null;
  const taskDue = task.dueDate ? new Date(task.dueDate).getTime() : null;
  if (itemDue !== taskDue) {
    task.dueDate = item.dueDate ?? undefined;
    changed = true;
  }

  if (!changed) return;

  await task.save();
  await syncProjectKpis(tenantId, workspaceId, task.projectId);
}

/** Ensure every project task has a linked roadmap item (for existing data). */
export async function backfillProjectTasksToRoadmap({ tenantId, workspaceId, projectId, actorId }) {
  const roadmap = await Roadmap.findOne({
    ...scope(tenantId, workspaceId),
    projectId: new mongoose.Types.ObjectId(projectId),
  });

  const linked = new Set();
  if (roadmap) {
    for (const phase of roadmap.phases) {
      for (const item of phase.items) {
        if (item.startupTaskId) linked.add(String(item.startupTaskId));
      }
    }
  }

  const tasks = await StartupTask.find({
    ...scope(tenantId, workspaceId),
    projectId: new mongoose.Types.ObjectId(projectId),
  }).lean();

  for (const task of tasks) {
    if (!linked.has(String(task._id))) {
      await syncStartupTaskToRoadmap(task, actorId);
    }
  }
}
