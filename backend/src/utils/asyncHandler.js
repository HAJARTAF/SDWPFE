/**
 * Wrap an async route handler so rejected promises flow into Express's
 * error pipeline (-> errorMiddleware) instead of crashing the process.
 *
 *   router.get("/foo", asyncHandler(async (req, res) => { ... }));
 */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
