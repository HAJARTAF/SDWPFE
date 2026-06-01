import { DesignProject } from "../../models/DesignProject.js";
import { DesignList } from "../../models/DesignList.js";
import { DesignTask } from "../../models/DesignTask.js";
import { scope } from "./utils.js";
import { ensureProjectLists } from "./projectService.js";

/**
 * First visit to an empty design workspace — one sample project + kanban task.
 */
export async function ensureDesignFoundationSeed({ tenantId, workspaceId, userId }) {
  const existing = await DesignProject.countDocuments({ ...scope(tenantId, workspaceId) });
  if (existing > 0) return;

  const project = await DesignProject.create({
    ...scope(tenantId, workspaceId),
    name: "Brand Refresh",
    title: "Brand Refresh",
    description: "Sample project — add deliverables, tasks, and approvals from the dashboard.",
    category: "branding",
    projectType: "full_agency",
    status: "active",
    priority: "high",
    progress: 15,
    completionPercentage: 15,
    createdBy: userId,
    updatedBy: userId,
  });

  await ensureProjectLists(tenantId, workspaceId, project._id);

  const lists = await DesignList.find({ ...scope(tenantId, workspaceId), projectId: project._id })
    .sort({ order: 1 })
    .lean();
  const todoList = lists.find((l) => l.statusGroup === "todo") ?? lists[0];

  if (todoList) {
    await DesignTask.create({
      ...scope(tenantId, workspaceId),
      projectId: project._id,
      listId: todoList._id,
      title: "Define creative direction",
      description: "Align on moodboard and typography before production.",
      status: "todo",
      priority: "medium",
      order: 0,
      createdBy: userId,
      assignedTo: userId,
    });
  }
}
