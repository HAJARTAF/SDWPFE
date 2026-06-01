import { Tenant } from "../models/Tenant.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLES, SECTORS, serializeTenant } from "../utils/roles.js";

/**
 * GET /api/tenant/current
 * Returns the tenant of the currently authenticated user.
 */
export async function getCurrentTenant(req, res) {
  if (!req.tenantId) throw ApiError.notFound("No tenant context");
  const tenant = await Tenant.findById(req.tenantId);
  if (!tenant) throw ApiError.notFound("Tenant not found");
  return res.json({ tenant: serializeTenant(tenant) });
}

/**
 * POST /api/tenant/create
 *
 * SuperAdmin-only: create a tenant WITHOUT also creating an Admin user.
 * For the normal "register a company" flow, use `POST /api/auth/register` —
 * that creates a tenant + its admin in one go.
 *
 * Body: { companyName, sector, plan? }
 */
export async function createTenant(req, res) {
  if (!req.user || req.user.role !== ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden("Only SuperAdmin can create empty tenants");
  }

  const { companyName, sector, plan } = req.body || {};
  if (!companyName || !sector) {
    throw ApiError.badRequest("companyName and sector are required");
  }
  if (!SECTORS.includes(sector)) {
    throw ApiError.badRequest(`Invalid sector. Must be one of: ${SECTORS.join(", ")}`);
  }

  const tenant = await Tenant.create({
    companyName,
    sector,
    plan: plan || "free",
  });

  return res.status(201).json({ tenant: serializeTenant(tenant) });
}
