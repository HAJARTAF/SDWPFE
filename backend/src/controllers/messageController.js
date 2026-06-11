import mongoose from "mongoose";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { Tenant } from "../models/Tenant.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLES } from "../utils/roles.js";
import {
  canAccessMessagingChannel,
  canWriteToMessagingChannel,
  getAllowedMessagingChannels,
} from "../utils/sectorMessaging.js";
import {
  getMemberAccessibleProjectIds,
  getMemberTeamIds,
  getStartupPersona,
} from "../services/startupSyncService.js";

function isTenantAdmin(user) {
  return user.role === ROLES.SUPER_ADMIN || user.role === ROLES.ADMIN;
}

function resolveObjectId(value) {
  if (!value) return null;
  if (typeof value === "object" && value._id) return value._id;
  return value;
}

/**
 * Load a conversation by `:conversationId` and verify the caller is a
 * participant (tenant Admins implicitly have access).
 *
 * Used as middleware below.
 */
export async function loadConversation(req, _res, next) {
  try {
    const { conversationId } = req.params;
    if (!mongoose.isValidObjectId(conversationId)) {
      throw ApiError.badRequest("Invalid conversationId");
    }
    const conv = await Conversation.findById(conversationId);
    if (!conv || String(conv.tenantId) !== String(req.user.tenantId)) {
      throw ApiError.notFound("Conversation not found");
    }
    if (conv.linkedStartupProjectId && conv.workspaceId) {
      const ctx = await loadWorkspaceMessagingContext(
        req.user,
        resolveObjectId(conv.workspaceId),
      );
      await ensureStartupProjectConversationParticipant(req.user, conv, ctx);
    }

    const isParticipant = conv.participants.some(
      (id) => String(id) === String(req.user._id)
    );
    if (!isParticipant && !isTenantAdmin(req.user)) {
      throw ApiError.forbidden("Not a participant of this conversation");
    }

    if (
      conv.workspaceId &&
      conv.channelKind &&
      conv.channelKind !== "general" &&
      !isTenantAdmin(req.user)
    ) {
      const ctx = await loadWorkspaceMessagingContext(
        req.user,
        resolveObjectId(conv.workspaceId),
      );
      if (
        !canAccessMessagingChannel(
          ctx.sector,
          ctx.workspaceRole,
          conv.channelKind
        )
      ) {
        throw ApiError.forbidden("You do not have access to this channel");
      }
      const [scoped] = await filterStartupScopedConversations([conv], req.user, ctx);
      if (!scoped) {
        throw ApiError.forbidden("You do not have access to this conversation");
      }
    }

    req.conversation = conv;
    next();
  } catch (err) {
    next(err);
  }
}

/* ---------- conversations ---------- */

/**
 * GET /api/conversations
 *
 * Returns every conversation the caller participates in, newest activity
 * first. Each row includes an `unreadCount` computed from messages whose
 * `readBy` doesn't include the caller.
 */
export async function listConversations(req, res) {
  const conversations = await Conversation.find({
    tenantId: req.user.tenantId,
    participants: req.user._id,
  })
    .sort({ lastMessageAt: -1, updatedAt: -1 })
    .populate("participants", "name email")
    .populate("workspaceId", "name type");

  // Compute unread counts in one go (one aggregation, not N queries).
  const ids = conversations.map((c) => c._id);
  const unread = await Message.aggregate([
    {
      $match: {
        conversationId: { $in: ids },
        deletedAt: null,
        senderId: { $ne: req.user._id },
        readBy: { $ne: req.user._id },
      },
    },
    { $group: { _id: "$conversationId", count: { $sum: 1 } } },
  ]);
  const unreadMap = new Map(unread.map((u) => [String(u._id), u.count]));

  return res.json({
    conversations: conversations.map((c) => ({
      ...c.toJSON(),
      unreadCount: unreadMap.get(String(c._id)) || 0,
    })),
  });
}

/**
 * POST /api/conversations
 * Body: { type: 'direct'|'group', participantIds: [userId, ...], name?, workspaceId? }
 *
 * For direct conversations between two users, this endpoint is idempotent:
 * if a direct conversation between the same pair already exists, it returns it.
 */
export async function createConversation(req, res) {
  const { type, participantIds = [], name, workspaceId, channelKind } = req.body || {};

  // Create / fetch a named workspace channel (same logic as POST …/workspace/:id/channels).
  if (type === "channel" && workspaceId && channelKind) {
    req.params = { ...req.params, workspaceId: String(workspaceId) };
    req.body = { channelKind, name, participantIds };
    return ensureWorkspaceChannel(req, res);
  }

  if (!["direct", "group"].includes(type)) {
    throw ApiError.badRequest("type must be 'direct', 'group', or 'channel' (with workspaceId + channelKind)");
  }
  if (!Array.isArray(participantIds) || participantIds.length === 0) {
    throw ApiError.badRequest("participantIds is required");
  }

  // Always include the caller.
  const participantSet = new Set(participantIds.map(String));
  participantSet.add(String(req.user._id));
  const participantList = Array.from(participantSet);

  // All participants must belong to the same tenant.
  const count = await User.countDocuments({
    _id: { $in: participantList },
    tenantId: req.user.tenantId,
  });
  if (count !== participantList.length) {
    throw ApiError.badRequest("All participants must belong to the same tenant");
  }

  if (type === "direct") {
    if (participantList.length !== 2) {
      throw ApiError.badRequest("Direct conversations must have exactly 2 participants");
    }
    const existing = await Conversation.findOne({
      tenantId: req.user.tenantId,
      type: "direct",
      participants: { $all: participantList, $size: 2 },
    });
    if (existing) return res.json({ conversation: existing.toJSON() });
  }

  const conversation = await Conversation.create({
    tenantId: req.user.tenantId,
    workspaceId: workspaceId || null,
    type,
    name,
    participants: participantList,
    createdBy: req.user._id,
  });
  return res.status(201).json({ conversation: conversation.toJSON() });
}

/**
 * GET /api/conversations/workspace/:workspaceId
 *
 * Returns the workspace-wide conversation for a given workspace. Caller
 * must already be a member of the workspace (or a tenant Admin).
 */
export async function getWorkspaceConversation(req, res) {
  const { workspaceId } = req.params;
  if (!mongoose.isValidObjectId(workspaceId)) {
    throw ApiError.badRequest("Invalid workspaceId");
  }

  if (!isTenantAdmin(req.user)) {
    const access = await UserWorkspaceAccess.findOne({
      userId: req.user._id,
      workspaceId,
    });
    if (!access) throw ApiError.forbidden("Not a member of this workspace");
  }

  const conversation = await Conversation.findOne({
    tenantId: req.user.tenantId,
    workspaceId,
    type: "workspace",
    channelKind: "general",
  });
  if (!conversation) throw ApiError.notFound("Workspace conversation not found");
  return res.json({ conversation: conversation.toJSON() });
}

async function assertWorkspaceMember(user, workspaceId) {
  if (!isTenantAdmin(user)) {
    const access = await UserWorkspaceAccess.findOne({
      userId: user._id,
      workspaceId,
    });
    if (!access) throw ApiError.forbidden("Not a member of this workspace");
  }
}

/**
 * Sector + workspace role for messaging ACL (tenant admins → full access).
 */
async function loadWorkspaceMessagingContext(user, workspaceId) {
  if (isTenantAdmin(user)) {
    const tenant = await Tenant.findById(user.tenantId).select("sector");
    return { sector: tenant?.sector ?? "education", workspaceRole: "owner" };
  }
  const access = await UserWorkspaceAccess.findOne({
    userId: user._id,
    workspaceId,
  }).select("workspaceRole");
  if (!access) throw ApiError.forbidden("Not a member of this workspace");
  const tenant = await Tenant.findById(user.tenantId).select("sector");
  return {
    sector: tenant?.sector ?? "education",
    workspaceRole: access.workspaceRole,
  };
}

function conversationChannelKind(conv) {
  if (conv.channelKind) return conv.channelKind;
  if (conv.type === "workspace") return "general";
  return null;
}

async function ensureStartupProjectConversationParticipant(user, conv, ctx) {
  if (ctx.sector !== "startup" || !conv.linkedStartupProjectId) return;
  const workspaceId = resolveObjectId(conv.workspaceId);
  if (!workspaceId) return;

  const persona = getStartupPersona(ctx.workspaceRole);
  if (persona !== "member" && persona !== "client") return;

  const projectId = String(conv.linkedStartupProjectId);
  let hasAccess = false;

  if (persona === "member") {
    const accessible = await getMemberAccessibleProjectIds(
      user.tenantId,
      workspaceId,
      user._id,
    );
    hasAccess = accessible.map(String).includes(projectId);
  } else if (persona === "client") {
    const { StartupProject } = await import("../models/StartupProject.js");
    const row = await StartupProject.findOne({
      tenantId: user.tenantId,
      workspaceId,
      clientUserId: user._id,
      _id: conv.linkedStartupProjectId,
    })
      .select("_id")
      .lean();
    hasAccess = Boolean(row);
  }

  if (!hasAccess) return;

  const already = conv.participants.some((id) => String(id) === String(user._id));
  if (!already) {
    conv.participants.push(user._id);
    await conv.save();
  }
}

async function filterStartupScopedConversations(conversations, user, ctx) {
  if (ctx.sector !== "startup") return conversations;
  const persona = getStartupPersona(ctx.workspaceRole);
  if (persona !== "member" && persona !== "client") return conversations;

  const workspaceId = resolveObjectId(conversations[0]?.workspaceId);
  if (!workspaceId) return conversations;

  const accessibleProjectIds = new Set(
    persona === "member"
      ? (await getMemberAccessibleProjectIds(user.tenantId, workspaceId, user._id)).map(String)
      : [],
  );
  const accessibleTeamIds = new Set(
    persona === "member"
      ? (await getMemberTeamIds(user.tenantId, workspaceId, user._id)).map(String)
      : [],
  );

  if (persona === "client") {
    const { StartupProject } = await import("../models/StartupProject.js");
    const clientProjects = await StartupProject.find({
      tenantId: user.tenantId,
      workspaceId,
      clientUserId: user._id,
    })
      .select("_id")
      .lean();
    for (const p of clientProjects) accessibleProjectIds.add(String(p._id));
  }

  return conversations.filter((conv) => {
    const kind = conversationChannelKind(conv);
    if (conv.linkedStartupProjectId) {
      return accessibleProjectIds.has(String(conv.linkedStartupProjectId));
    }
    if (conv.linkedStartupTeamId) {
      return accessibleTeamIds.has(String(conv.linkedStartupTeamId));
    }
    if (kind === "project" || kind === "team") {
      return false;
    }
    return true;
  });
}

/**
 * GET /api/conversations/workspace/:workspaceId/channels
 *
 * Lists every conversation in this workspace the caller participates in.
 */
export async function listWorkspaceChannels(req, res) {
  const { workspaceId } = req.params;
  if (!mongoose.isValidObjectId(workspaceId)) {
    throw ApiError.badRequest("Invalid workspaceId");
  }
  await assertWorkspaceMember(req.user, workspaceId);
  const ctx = await loadWorkspaceMessagingContext(req.user, workspaceId);
  const allowedKinds = getAllowedMessagingChannels(ctx.sector, ctx.workspaceRole);

  const conversations = await Conversation.find({
    tenantId: req.user.tenantId,
    workspaceId,
    participants: req.user._id,
  })
    .sort({ lastMessageAt: -1, updatedAt: -1 })
    .populate("participants", "name email");

  let filtered =
    allowedKinds === null
      ? conversations
      : conversations.filter((c) => {
          const kind = conversationChannelKind(c);
          return !kind || kind === "general" || allowedKinds.includes(kind);
        });

  filtered = await filterStartupScopedConversations(filtered, req.user, ctx);

  const ids = filtered.map((c) => c._id);
  const unread = await Message.aggregate([
    {
      $match: {
        conversationId: { $in: ids },
        deletedAt: null,
        senderId: { $ne: req.user._id },
        readBy: { $ne: req.user._id },
      },
    },
    { $group: { _id: "$conversationId", count: { $sum: 1 } } },
  ]);
  const unreadMap = new Map(unread.map((u) => [String(u._id), u.count]));

  return res.json({
    conversations: filtered.map((c) => ({
      ...c.toJSON(),
      unreadCount: unreadMap.get(String(c._id)) || 0,
    })),
  });
}

/**
 * POST /api/conversations/workspace/:workspaceId/channels
 * Body: { channelKind, name, participantIds? }
 *
 * Idempotent: returns existing channel for workspace + channelKind.
 */
export async function ensureWorkspaceChannel(req, res) {
  const { workspaceId } = req.params;
  const { channelKind, name, participantIds = [] } = req.body || {};

  if (!mongoose.isValidObjectId(workspaceId)) {
    throw ApiError.badRequest("Invalid workspaceId");
  }
  if (!channelKind || typeof channelKind !== "string") {
    throw ApiError.badRequest("channelKind is required");
  }
  if (channelKind === "general") {
    throw ApiError.badRequest("Use GET /conversations/workspace/:id for the general channel");
  }
  if (!name || typeof name !== "string") {
    throw ApiError.badRequest("name is required");
  }

  await assertWorkspaceMember(req.user, workspaceId);
  const ctx = await loadWorkspaceMessagingContext(req.user, workspaceId);
  if (!canAccessMessagingChannel(ctx.sector, ctx.workspaceRole, channelKind)) {
    throw ApiError.forbidden("You do not have access to this messaging channel");
  }

  const existing = await Conversation.findOne({
    tenantId: req.user.tenantId,
    workspaceId,
    channelKind,
  });
  if (existing) {
    if (!existing.participants.some((id) => String(id) === String(req.user._id))) {
      if (
        !canAccessMessagingChannel(ctx.sector, ctx.workspaceRole, channelKind)
      ) {
        throw ApiError.forbidden("You do not have access to this messaging channel");
      }
      existing.participants.push(req.user._id);
      await existing.save();
    }
    return res.json({ conversation: existing.toJSON() });
  }

  const participantSet = new Set(participantIds.map(String));
  participantSet.add(String(req.user._id));

  const memberships = await UserWorkspaceAccess.find({ workspaceId }).select(
    "userId workspaceRole"
  );
  const tenant = await Tenant.findById(req.user.tenantId).select("sector");
  const sector = tenant?.sector ?? "education";

  const isStartupProjectChannel =
    sector === "startup" && (channelKind === "project" || channelKind === "team");

  if (!isStartupProjectChannel) {
    for (const m of memberships) {
      if (canAccessMessagingChannel(sector, m.workspaceRole, channelKind)) {
        participantSet.add(String(m.userId));
      }
    }
  }

  const participantList = Array.from(participantSet);
  const count = await User.countDocuments({
    _id: { $in: participantList },
    tenantId: req.user.tenantId,
  });
  if (count !== participantList.length) {
    throw ApiError.badRequest("All participants must belong to the same tenant");
  }

  const conversation = await Conversation.create({
    tenantId: req.user.tenantId,
    workspaceId,
    type: "group",
    channelKind,
    name: name.trim(),
    participants: participantList,
    createdBy: req.user._id,
  });
  return res.status(201).json({ conversation: conversation.toJSON() });
}

/* ---------- messages ---------- */

/**
 * GET /api/conversations/:conversationId/messages
 * Optional query: ?before=<ISO timestamp>&limit=50
 *
 * Cursor-paginated, newest first. Pass the createdAt of the oldest
 * message you've already loaded as `before` to fetch the next page.
 */
export async function listMessages(req, res) {
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  const filter = {
    conversationId: req.conversation._id,
    deletedAt: null,
  };
  if (req.query.before) {
    const before = new Date(req.query.before);
    if (Number.isNaN(before.getTime())) {
      throw ApiError.badRequest("Invalid 'before' timestamp");
    }
    filter.createdAt = { $lt: before };
  }
  const messages = await Message.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate("senderId", "name email");
  return res.json({ messages: messages.map((m) => m.toJSON()) });
}

/**
 * POST /api/conversations/:conversationId/messages
 * Body: { content?, attachments?: [{ url, name, contentType?, size? }] }
 *
 * Persists the message and bumps the conversation's lastMessageAt for inbox
 * ordering. (Real-time fan-out via WebSocket lives in a future Socket.IO
 * gateway — this endpoint is the persistence half.)
 */
export async function sendMessage(req, res) {
  const { content, attachments = [] } = req.body || {};
  if (!content && (!attachments || attachments.length === 0)) {
    throw ApiError.badRequest("Message must have content or attachments");
  }

  const conv = req.conversation;
  if (conv.workspaceId && conv.channelKind && !isTenantAdmin(req.user)) {
    const ctx = await loadWorkspaceMessagingContext(req.user, conv.workspaceId);
    if (!canWriteToMessagingChannel(ctx.sector, ctx.workspaceRole, conv.channelKind)) {
      throw ApiError.forbidden("This channel is read-only for your role");
    }
  }

  const message = await Message.create({
    tenantId: req.user.tenantId,
    conversationId: req.conversation._id,
    senderId: req.user._id,
    content,
    attachments,
    readBy: [req.user._id], // the sender has implicitly read it
  });

  // Denormalised fields for fast inbox listings.
  req.conversation.lastMessageAt = message.createdAt;
  req.conversation.lastMessagePreview =
    (content || `[${attachments.length} attachment(s)]`).slice(0, 140);
  await req.conversation.save();

  return res.status(201).json({ message: message.toJSON() });
}

/**
 * POST /api/conversations/:conversationId/read
 *
 * Marks every message in the conversation that the caller hasn't read yet
 * as read. Cheap (one updateMany) and idempotent.
 */
export async function markRead(req, res) {
  await Message.updateMany(
    {
      conversationId: req.conversation._id,
      senderId: { $ne: req.user._id },
      readBy: { $ne: req.user._id },
    },
    { $addToSet: { readBy: req.user._id } }
  );
  return res.status(204).end();
}
