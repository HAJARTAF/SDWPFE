/**
 * Role definitions for RBAC.
 *
 * Hierarchy (high -> low):
 *   SuperAdmin > Admin > Manager > Contributor
 *
 * SuperAdmin is platform-level (can manage all tenants).
 * Admin is tenant-level (owns the workspace).
 */
export const ROLES = Object.freeze({
  SUPER_ADMIN: "SuperAdmin",
  ADMIN: "Admin",
  MANAGER: "Manager",
  CONTRIBUTOR: "Contributor",
});

export const ALL_ROLES = Object.values(ROLES);

// Numeric ranks for "at least this role" checks
export const ROLE_RANK = Object.freeze({
  [ROLES.CONTRIBUTOR]: 1,
  [ROLES.MANAGER]: 2,
  [ROLES.ADMIN]: 3,
  [ROLES.SUPER_ADMIN]: 4,
});

export const SECTORS = Object.freeze([
  "education",
  "startup",
  "hr",
  "custom",
]);

/** Legacy tenant sectors still stored in MongoDB map to Custom Workspace. */
export function normalizeSector(sector) {
  if (sector === "architecture" || sector === "engineering" || sector === "design") {
    return "custom";
  }
  return sector;
}

export function serializeTenant(tenant) {
  if (!tenant) return null;
  const json = typeof tenant.toJSON === "function" ? tenant.toJSON() : { ...tenant };
  json.sector = normalizeSector(json.sector);
  return json;
}
