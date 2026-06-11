import * as roadmapService from "../services/roadmapService.js";
import { PERMISSIONS } from "../utils/permissions.js";

export async function listRoadmaps(req, res) {
  roadmapService.assertRoadmapRead(req);
  const roadmaps = await roadmapService.listRoadmaps(req, {
    projectId: req.query.projectId,
  });
  res.json({ roadmaps });
}

export async function createRoadmap(req, res) {
  roadmapService.assertRoadmapManage(req);
  const roadmap = await roadmapService.createRoadmap(req, req.body);
  res.status(201).json({ roadmap });
}

export async function updateRoadmap(req, res) {
  roadmapService.assertRoadmapManage(req);
  const roadmap = await roadmapService.updateRoadmap(req, req.params.id, req.body);
  res.json({ roadmap });
}

export async function deleteRoadmap(req, res) {
  roadmapService.assertRoadmapManage(req);
  await roadmapService.deleteRoadmap(req, req.params.id);
  res.json({ ok: true });
}

export async function addPhase(req, res) {
  roadmapService.assertRoadmapWrite(req);
  const roadmap = await roadmapService.addPhase(req, req.params.id, req.body);
  res.status(201).json({ roadmap });
}

export async function updatePhase(req, res) {
  roadmapService.assertRoadmapWrite(req);
  const roadmap = await roadmapService.updatePhase(req, req.params.id, req.params.phaseId, req.body);
  res.json({ roadmap });
}

export async function deletePhase(req, res) {
  roadmapService.assertRoadmapWrite(req);
  const roadmap = await roadmapService.deletePhase(req, req.params.id, req.params.phaseId);
  res.json({ roadmap });
}

export async function addItem(req, res) {
  roadmapService.assertRoadmapWrite(req);
  const roadmap = await roadmapService.addItem(
    req,
    req.params.id,
    req.params.phaseId,
    req.body,
  );
  res.status(201).json({ roadmap });
}

export async function updateItem(req, res) {
  roadmapService.assertRoadmapContribute(req);
  const roadmap = await roadmapService.updateItem(
    req,
    req.params.id,
    req.params.phaseId,
    req.params.itemId,
    req.body,
  );
  res.json({ roadmap });
}

export async function deleteItem(req, res) {
  roadmapService.assertRoadmapWrite(req);
  const roadmap = await roadmapService.deleteItem(
    req,
    req.params.id,
    req.params.phaseId,
    req.params.itemId,
  );
  res.json({ roadmap });
}

export async function addComment(req, res) {
  roadmapService.assertRoadmapContribute(req);
  const roadmap = await roadmapService.addComment(
    req,
    req.params.id,
    req.params.itemId,
    req.body.message,
  );
  res.json({ roadmap });
}

/** Expose permission constants for route guards */
export { PERMISSIONS };
