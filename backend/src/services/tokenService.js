import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

/**
 * Build a signed JWT for a user. The payload is intentionally minimal —
 * we re-fetch the user from DB on every request, so we don't bake stale
 * data (role, etc.) into long-lived tokens.
 */
export function signAuthToken(user) {
  const payload = {
    sub: user._id.toString(),
    tenantId: user.tenantId ? user.tenantId.toString() : null,
    role: user.role,
  };
  return jwt.sign(payload, env.jwt.secret, { expiresIn: env.jwt.expiresIn });
}

export function verifyAuthToken(token) {
  return jwt.verify(token, env.jwt.secret);
}

/**
 * Helper to set the auth token as an httpOnly cookie on the response.
 * Frontend can ALSO read it from the JSON body (`token`) if it prefers
 * localStorage — we deliver both for flexibility.
 */
export function setAuthCookie(res, token) {
  res.cookie("sdw_token", token, {
    httpOnly: true,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    // 7 days in ms — must match JWT_EXPIRES_IN
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearAuthCookie(res) {
  res.clearCookie("sdw_token", { path: "/" });
}
