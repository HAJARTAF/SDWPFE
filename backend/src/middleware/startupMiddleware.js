import { ApiError } from "../utils/ApiError.js";

export function assertStartupTenant(req) {
  if (req.tenant?.sector !== "startup") {
    throw ApiError.forbidden("Startup workspace features are only available for Startup / Tech tenants");
  }
}
