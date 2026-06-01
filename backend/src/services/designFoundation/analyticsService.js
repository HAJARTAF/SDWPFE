import { DesignProject } from "../../models/DesignProject.js";
import { DesignTask } from "../../models/DesignTask.js";
import { DesignApproval } from "../../models/DesignApproval.js";
import { DesignFile } from "../../models/DesignFile.js";
import { DesignDailyWorkflow } from "../../models/DesignDailyWorkflow.js";
import { scope } from "./utils.js";
import { fetchProjectAnalytics } from "./projectService.js";

export async function workspaceAnalytics(tenantId, workspaceId) {
  const s = scope(tenantId, workspaceId);
  const [projectCount, activeProjects, taskStats, pendingApprovals, fileCount, recentWorkflow] =
    await Promise.all([
      DesignProject.countDocuments({ ...s, archived: false }),
      DesignProject.countDocuments({ ...s, archived: false, status: "active" }),
      DesignTask.aggregate([
        { $match: s },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      DesignApproval.countDocuments({
        ...s,
        status: { $in: ["submitted", "under_review", "client_review", "changes_requested"] },
      }),
      DesignFile.countDocuments(s),
      DesignDailyWorkflow.find(s).sort({ date: -1 }).limit(14).lean(),
    ]);

  const tasksByStatus = Object.fromEntries(taskStats.map((r) => [r._id, r.count]));
  const totalTasks = taskStats.reduce((n, r) => n + r.count, 0);

  return {
    projectCount,
    activeProjects,
    totalTasks,
    tasksByStatus,
    pendingApprovals,
    fileCount,
    recentWorkflowDays: recentWorkflow.length,
    workedHoursLast14: recentWorkflow.reduce((n, w) => n + (w.workedHours ?? 0), 0),
  };
}

export { fetchProjectAnalytics };
