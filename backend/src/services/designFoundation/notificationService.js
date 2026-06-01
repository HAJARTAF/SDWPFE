import { DesignNotification } from "../../models/DesignNotification.js";
import { scope, mapId, asObjectId } from "./utils.js";

export async function listNotifications(tenantId, workspaceId, userId, { unreadOnly } = {}) {
  const q = {
    ...scope(tenantId, workspaceId),
    userId: asObjectId(userId),
  };
  if (unreadOnly) q.readAt = { $exists: false };
  const rows = await DesignNotification.find(q).sort({ createdAt: -1 }).limit(100).lean();
  return rows.map((r) =>
    mapId({
      ...r,
      _id: r._id,
      read: Boolean(r.readAt) || r.read === true,
      message: r.message ?? r.body,
      recipientId: r.recipientId ?? r.userId,
    })
  );
}

export async function markRead(tenantId, workspaceId, userId, notificationId) {
  const doc = await DesignNotification.findOneAndUpdate(
    {
      _id: asObjectId(notificationId),
      ...scope(tenantId, workspaceId),
      userId: asObjectId(userId),
    },
    { $set: { readAt: new Date(), read: true } },
    { new: true }
  );
  if (!doc) throw Object.assign(new Error("Notification not found"), { status: 404 });
  return mapId(doc);
}

export async function markAllRead(tenantId, workspaceId, userId) {
  await DesignNotification.updateMany(
    { ...scope(tenantId, workspaceId), userId: asObjectId(userId), readAt: { $exists: false } },
    { $set: { readAt: new Date(), read: true } }
  );
  return { ok: true };
}
