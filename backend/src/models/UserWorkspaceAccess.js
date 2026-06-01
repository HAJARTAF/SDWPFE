import mongoose from "mongoose";
import { ALL_WORKSPACE_ROLES, WORKSPACE_ROLES } from "../utils/permissions.js";

/**
 * Many-to-many membership between User and Workspace, with role + permissions.
 *
 * Why a junction collection rather than embedding member arrays on Workspace?
 *   - Per-user permissions can be customised without bloating the workspace doc.
 *   - Easy to "find all workspaces user X belongs to" via an index on userId.
 *   - Easy to "find all students in workspace Y" via an index on workspaceId.
 *   - Avoids the 16 MB document limit when workspaces have thousands of members.
 *
 * Single source of truth — `Workspace` itself never stores `teacherIds` or
 * `studentIds`. Query this collection by `workspaceRole` instead.
 */
const userWorkspaceAccessSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    workspaceRole: {
      type: String,
      enum: ALL_WORKSPACE_ROLES,
      default: WORKSPACE_ROLES.MEMBER,
    },
    /**
     * Effective permissions for this user in this workspace.
     * Seeded from DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE at creation time,
     * but can be customised per-user without changing the role.
     */
    permissions: {
      type: [String],
      default: [],
    },
    /**
     * Modules visible in the sidebar for this user in this workspace.
     * Seeded from DEFAULT_VISIBILITY_BY_WORKSPACE_ROLE at creation time.
     */
    dashboardVisibility: {
      type: [String],
      default: [],
    },
    /**
     * Functional responsibilities (accountability), separate from permissions.
     * e.g. manage_exams, manage_projects — seeded per sector/role.
     */
    responsibilities: {
      type: [String],
      default: [],
    },
    /**
     * Education sector: course names this teacher is responsible for (e.g. "Algorithms").
     * Department heads (manager/admin/owner) see all courses without using this list.
     */
    teachingCourses: {
      type: [String],
      default: [],
    },
    /**
     * Department-built weekly schedule for this teacher (professor timetable).
     * Set by the department head; shown on the teacher dashboard instead of the full class grid.
     */
    teacherSchedule: {
      type: [
        {
          day: {
            type: String,
            enum: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          },
          startTime: String,
          endTime: String,
          subject: String,
          room: String,
          professorName: String,
          courseType: {
            type: String,
            enum: [
              "cours",
              "td",
              "tp",
              "exercise",
              "quiz",
              "exam",
              "oral",
              "workshop",
              "meeting",
              "event",
            ],
            default: "cours",
          },
          title: { type: String, trim: true, maxlength: 200 },
          description: { type: String, trim: true, maxlength: 500 },
          className: { type: String, trim: true, maxlength: 120 },
        },
      ],
      default: [],
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

// A user can have at most one row per workspace.
userWorkspaceAccessSchema.index({ userId: 1, workspaceId: 1 }, { unique: true });

userWorkspaceAccessSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

userWorkspaceAccessSchema.methods.hasPermission = function hasPermission(perm) {
  return this.permissions.includes(perm);
};

export const UserWorkspaceAccess = mongoose.model(
  "UserWorkspaceAccess",
  userWorkspaceAccessSchema
);
