import mongoose from "mongoose";

/**
 * Workspace = any container of people and resources inside a tenant.
 *
 * A single `Workspace` model represents departments, teams, classes, grades,
 * and groups. They differ only by `type` and a few optional fields. This
 * gives us one set of CRUD endpoints, one access-control model, and
 * straightforward hierarchical navigation via `parentWorkspaceId`.
 *
 *   tenant
 *     └── workspace (type=department, parent=null)
 *           └── workspace (type=grade,    parent=department._id)
 *                 └── workspace (type=class, parent=grade._id, schedule={...})
 */

const WORKSPACE_TYPES = ["department", "team", "class", "grade", "group", "other"];

/**
 * Schedule sub-doc — only meaningful for class/grade workspaces.
 * Free-form intentionally; the frontend renders it as it sees fit.
 */
const scheduleSlotSchema = new mongoose.Schema(
  {
    day: {
      type: String,
      enum: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
    },
    startTime: String, // "08:00"
    endTime: String,   // "09:30"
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
    color: String,
  },
  { _id: false }
);

const workspaceSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Workspace name is required"],
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    type: {
      type: String,
      enum: WORKSPACE_TYPES,
      default: "department",
    },
    /**
     * Optional parent — if set, this is a sub-workspace.
     * Used to build hierarchies (department → grade → class).
     */
    parentWorkspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      default: null,
      index: true,
    },
    /**
     * Per-workspace dashboard customisation. Overrides the sector defaults
     * (e.g. a class might enable `assignments` but disable `analytics`).
     */
    dashboardConfig: {
      enabledModules: {
        type: [String],
        default: undefined, // undefined = inherit from sector defaults
      },
      sectorOverride: {
        type: String,
        default: undefined,
      },
    },
    // Class-specific extras (ignored when type is not class/grade)
    schedule: {
      type: [scheduleSlotSchema],
      default: undefined,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Workspaces with the same name are allowed across tenants & under different parents,
// but unique per (tenant, parent, name) — prevents duplicates in the same scope.
workspaceSchema.index(
  { tenantId: 1, parentWorkspaceId: 1, name: 1 },
  { unique: true }
);

workspaceSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const WORKSPACE_TYPES_ENUM = WORKSPACE_TYPES;
export const Workspace = mongoose.model("Workspace", workspaceSchema);
