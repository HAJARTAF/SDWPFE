import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { hrDocumentUpload } from "../middleware/hrUploadMiddleware.js";
import * as hrPublicService from "../services/hrPublicService.js";

const router = Router();

router.get("/jobs/:jobId", asyncHandler(async (req, res) => {
  const data = await hrPublicService.getPublicJob(req.params.jobId);
  res.json(data);
}));

router.post(
  "/jobs/:jobId/apply",
  hrDocumentUpload.single("cv"),
  asyncHandler(async (req, res) => {
    const data = await hrPublicService.submitPublicApplication(req.params.jobId, req);
    res.status(201).json(data);
  }),
);

export default router;
