import { ApiError } from "../utils/ApiError.js";
import {
  getSocialManagerHub,
  createScheduledPost,
  updateScheduledPost,
  duplicateScheduledPost,
  deleteScheduledPost,
  createCreativeRequest,
  updateCreativeRequest,
  markNotificationsRead,
} from "../services/socialMediaManagerService.js";
import {
  getBudgetOverview,
  upsertPlatformAllocation,
  saveContentPromotion,
  createBudgetRequest,
  recordSpending,
} from "../services/designBudgetService.js";

function assertDesignTenant(req) {
  if (req.tenant?.sector !== "design") {
    throw ApiError.forbidden("Social media modules require a Design & Communication tenant");
  }
}

function assertSocialManager(req) {
  const role =
    req.effectiveAccess?.workspaceRole ??
    req.workspaceAccess?.workspaceRole ??
    "member";
  if (role === "tenant-admin") return;
  const allowed = new Set(["owner", "admin", "manager", "teacher"]);
  if (!allowed.has(role)) {
    throw ApiError.forbidden(
      "You need Social Media Manager access (owner, admin, manager, or social media role) to manage content."
    );
  }
}

/** GET /design/social/hub */
export async function getSocialHub(req, res) {
  assertDesignTenant(req);
  const hub = await getSocialManagerHub(req.user.tenantId, req.workspace._id, req.user._id);
  return res.json(hub);
}

/** POST /design/social/posts */
export async function postCreateScheduled(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  const { title, scheduledAt } = req.body || {};
  if (!title?.trim() || !scheduledAt) throw ApiError.badRequest("title and scheduledAt required");
  const post = await createScheduledPost(req.user.tenantId, req.workspace._id, req.user._id, req.body);
  return res.status(201).json({ post });
}

/** PATCH /design/social/posts/:id */
export async function patchScheduled(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  const post = await updateScheduledPost(req.user.tenantId, req.workspace._id, req.params.id, req.body);
  if (!post) throw ApiError.notFound("Post not found");
  return res.json({ post });
}

/** POST /design/social/posts/:id/duplicate */
export async function postDuplicate(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  const post = await duplicateScheduledPost(req.user.tenantId, req.workspace._id, req.user._id, req.params.id);
  if (!post) throw ApiError.notFound("Post not found");
  return res.status(201).json({ post });
}

/** DELETE /design/social/posts/:id */
export async function deleteScheduled(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  const ok = await deleteScheduledPost(req.user.tenantId, req.workspace._id, req.params.id);
  if (!ok) throw ApiError.notFound("Post not found");
  return res.status(204).end();
}

/** GET /design/social/budget */
export async function getSocialBudget(req, res) {
  assertDesignTenant(req);
  const budget = await getBudgetOverview(
    req.user.tenantId,
    req.workspace._id,
    req.query.campaignId
  );
  return res.json(budget);
}

/** POST /design/social/platform-allocations */
export async function postPlatformAllocation(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  try {
    const allocation = await upsertPlatformAllocation(
      req.user.tenantId,
      req.workspace._id,
      req.user._id,
      req.body
    );
    if (!allocation) throw ApiError.notFound("Campaign not found");
    return res.status(201).json({ allocation });
  } catch (e) {
    if (e.statusCode === 400) throw ApiError.badRequest(e.message);
    throw e;
  }
}

/** POST /design/social/posts/:id/promotion */
export async function postContentPromotion(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  const postId = req.params.id;
  if (!postId || postId === "undefined") {
    throw ApiError.badRequest("Invalid post id");
  }
  const promotion = await saveContentPromotion(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    postId,
    req.body
  );
  return res.json({ promotion });
}

/** POST /design/social/spending */
export async function postSpending(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  const record = await recordSpending(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ record });
}

/** POST /design/social/budget-requests */
export async function postBudgetRequest(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  if (!req.body?.campaignId || !req.body?.requestedAmount || !req.body?.reason) {
    throw ApiError.badRequest("campaignId, requestedAmount, and reason required");
  }
  const request = await createBudgetRequest(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ request });
}

/** POST /design/social/creative-requests */
export async function postCreativeRequest(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  if (!req.body?.title?.trim()) throw ApiError.badRequest("title required");
  const request = await createCreativeRequest(req.user.tenantId, req.workspace._id, req.user._id, req.body);
  return res.status(201).json({ request });
}

/** PATCH /design/social/creative-requests/:id */
export async function patchCreativeRequest(req, res) {
  assertDesignTenant(req);
  assertSocialManager(req);
  const request = await updateCreativeRequest(req.user.tenantId, req.workspace._id, req.params.id, req.body);
  if (!request) throw ApiError.notFound("Creative request not found");
  return res.json({ request });
}

/** POST /design/social/notifications/read */
export async function postNotificationsRead(req, res) {
  assertDesignTenant(req);
  await markNotificationsRead(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body?.ids
  );
  return res.json({ ok: true });
}
