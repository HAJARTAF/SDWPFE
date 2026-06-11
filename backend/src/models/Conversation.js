import mongoose from "mongoose";

/**
 * Conversation = a thread of messages, scoped to a tenant.
 *
 * Three flavours:
 *   - `direct`    — 1:1 DM between two users (workspaceId optional)
 *   - `group`     — small custom group, can be cross-workspace
 *   - `workspace` — the canonical chat of an entire workspace (every member of
 *                   that workspace is implicitly a participant)
 *
 * Participants are explicitly listed for direct/group (so we can query
 * "conversations of user X"). For `workspace` conversations we *also* keep
 * participants in sync when membership changes, so the same query works.
 *
 * Real-time / WebSocket support: this schema is intentionally compatible with
 * a future Socket.IO layer — clients subscribe to `conversation:{id}` rooms.
 */
const conversationSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      index: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: ["direct", "group", "workspace"],
      required: true,
    },
    /**
     * Sector / org channel within a workspace (project, teacher_parent, team…).
     * `general` = default workspace-wide thread (type `workspace`).
     */
    channelKind: {
      type: String,
      trim: true,
      default: "general",
      index: true,
    },
    /** Display name. Auto-generated for direct chats from participant names. */
    name: { type: String, trim: true, maxlength: 120 },
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        index: true,
      },
    ],
    /** Education: student this thread is about (teacher↔parent DMs). */
    linkedStudentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    /** Startup sector: project-scoped discussion thread. */
    linkedStartupProjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StartupProject",
      default: null,
      index: true,
    },
    /** Startup sector: team-scoped private conversation. */
    linkedStartupTeamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StartupTeam",
      default: null,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    lastMessageAt: { type: Date, default: null },
    lastMessagePreview: { type: String, default: null }, // denormalised for inbox lists
  },
  { timestamps: true }
);

// For fast "list conversations of user X" queries, plus ordering by activity.
conversationSchema.index({ tenantId: 1, participants: 1, lastMessageAt: -1 });

// Exactly one workspace-wide general thread per workspace.
conversationSchema.index(
  { workspaceId: 1, channelKind: 1 },
  {
    unique: true,
    partialFilterExpression: { type: "workspace", channelKind: "general" },
  }
);

// One generic named channel per workspace (non-startup project chat, teacher–parent, …).
conversationSchema.index(
  { tenantId: 1, workspaceId: 1, channelKind: 1 },
  {
    unique: true,
    partialFilterExpression: {
      workspaceId: { $exists: true, $ne: null },
      channelKind: { $nin: ["general", null] },
      linkedStartupProjectId: null,
      linkedStartupTeamId: null,
    },
  }
);

// Startup: one conversation per assigned project (team-scoped participants).
conversationSchema.index(
  { tenantId: 1, workspaceId: 1, linkedStartupProjectId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      linkedStartupProjectId: { $exists: true, $ne: null },
    },
  }
);

conversationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const Conversation = mongoose.model("Conversation", conversationSchema);
