/**
 * Design sector acceptance smoke checks (no HTTP).
 * Creates isolated tenant/workspace IDs, verifies side-effects, then cleans up.
 */
import dotenv from "dotenv";
import mongoose from "mongoose";
import { DesignProject } from "../src/models/DesignProject.js";
import { DesignList } from "../src/models/DesignList.js";
import { DesignProjectActivity } from "../src/models/DesignProjectActivity.js";
import { DesignNotification } from "../src/models/DesignNotification.js";
import { DesignCalendarEvent } from "../src/models/DesignCalendarEvent.js";
import { DesignContentPost } from "../src/models/DesignContentPost.js";
import { DesignTask } from "../src/models/DesignTask.js";
import { ensureDesignAgencySeed } from "../src/services/designAgencyService.js";
import { createPmProject, createPmTask } from "../src/services/designProjectManagerService.js";
import { createScheduledPost } from "../src/services/socialMediaManagerService.js";

dotenv.config();

const tenantId = new mongoose.Types.ObjectId();
const workspaceId = new mongoose.Types.ObjectId();
const pmUserId = new mongoose.Types.ObjectId();
const designerUserId = new mongoose.Types.ObjectId();

function scope() {
  return { tenantId, workspaceId };
}

async function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function cleanup() {
  const s = scope();
  await Promise.all([
    DesignProject.deleteMany(s),
    DesignList.deleteMany(s),
    DesignTask.deleteMany(s),
    DesignProjectActivity.deleteMany(s),
    DesignNotification.deleteMany(s),
    DesignCalendarEvent.deleteMany(s),
    DesignContentPost.deleteMany(s),
  ]);
}

async function main() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGO_URI not set");
  await mongoose.connect(uri);

  await cleanup();

  const before = await DesignProject.countDocuments(scope());
  await ensureDesignAgencySeed({ tenantId, workspaceId, userId: pmUserId });
  const afterSeed = await DesignProject.countDocuments(scope());
  await assert(before === afterSeed, "ensureDesignAgencySeed must not create projects");

  const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const project = await createPmProject(tenantId, workspaceId, pmUserId, {
    projectName: "Acceptance Project",
    dueDate,
    autoNotifications: true,
    memberIds: [String(designerUserId)],
  });
  await assert(project?.id || project?._id, "createPmProject failed");

  const projectId = project.id ?? String(project._id);
  const lists = await DesignList.countDocuments({ ...scope(), projectId });
  await assert(lists === 6, `expected 6 kanban lists, got ${lists}`);

  const activity = await DesignProjectActivity.countDocuments({
    ...scope(),
    type: "project_created",
  });
  await assert(activity >= 1, "project_created activity missing");

  const calendar = await DesignCalendarEvent.countDocuments({ ...scope(), projectId });
  await assert(calendar >= 1, "project timeline calendar event missing");

  const post = await createScheduledPost(tenantId, workspaceId, pmUserId, {
    title: "Acceptance Post",
    scheduledAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
    assignedDesignerId: String(designerUserId),
  });
  await assert(post?.id || post?._id, "createScheduledPost failed");

  const postActivity = await DesignProjectActivity.countDocuments({
    ...scope(),
    type: "post_created",
  });
  await assert(postActivity >= 1, "post_created activity missing");

  const designerNotif = await DesignNotification.countDocuments({
    ...scope(),
    userId: designerUserId,
    type: "scheduled_post",
  });
  await assert(designerNotif >= 1, "designer notification for scheduled post missing");

  const task = await createPmTask(tenantId, workspaceId, pmUserId, projectId, {
    title: "Acceptance Task",
    dueDate,
    assigneeIds: [String(designerUserId)],
  });
  await assert(task?.id || task?._id, "createPmTask failed");

  const taskDueEvents = await DesignCalendarEvent.countDocuments({
    ...scope(),
    projectId,
    eventType: "task_due",
  });
  await assert(taskDueEvents >= 1, "task due calendar event missing");

  await cleanup();
  await mongoose.disconnect();

  console.log(
    JSON.stringify(
      {
        ok: true,
        checks: [
          "no_seed_on_empty_workspace",
          "pm_create_project_kanban_activity_calendar",
          "social_create_post_activity_notification",
          "pm_create_task_due_calendar",
        ],
      },
      null,
      2
    )
  );
}

main().catch(async (err) => {
  console.error(err);
  try {
    await cleanup();
    await mongoose.disconnect();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
