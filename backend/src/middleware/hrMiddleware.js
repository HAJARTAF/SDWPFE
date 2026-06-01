import { ApiError } from "../utils/ApiError.js";

export function assertHrTenant(req) {
  if (req.tenant?.sector !== "hr") {
    throw ApiError.forbidden("HR workspace features are only available for Human Resources tenants");
  }
}
