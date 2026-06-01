import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { isProduction } from "../config/env.js";

/**
 * 404 handler — Express has no built-in for "no route matched".
 */
export function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Centralised error responder.
 * Converts known error types (ApiError, Mongoose validation, duplicate key, etc.)
 * into a consistent JSON envelope: { error: { message, details? } }.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let statusCode = 500;
  let message = "Internal server error";
  let details;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    details = err.details;
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = "Validation failed";
    details = Object.fromEntries(
      Object.entries(err.errors).map(([k, v]) => [k, v.message])
    );
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err && err.code === 11000) {
    statusCode = 409;
    message = "Duplicate value";
    details = err.keyValue;
  } else if (err && err.message) {
    message = err.message;
  }

  if (!isProduction) {
    // Log everything in dev so it's easy to debug
    console.error(`[error] ${statusCode} ${message}`);
    if (err.stack) console.error(err.stack);
  } else if (statusCode >= 500) {
    // In prod, only log server errors
    console.error("[error]", err);
  }

  res.status(statusCode).json({
    error: {
      message,
      ...(details ? { details } : {}),
    },
  });
}
