import mongoose from "mongoose";
import { Conversation } from "../models/Conversation.js";

/**
 * Idempotent direct conversation for education private threads.
 */
export async function ensureEducationDirectConversation({
  tenantId,
  workspaceId,
  participantIds,
  channelKind,
  linkedStudentId,
  name,
  createdBy,
}) {
  const sorted = [...participantIds].map((id) => new mongoose.Types.ObjectId(id)).sort((a, b) =>
    String(a).localeCompare(String(b))
  );

  const base = {
    tenantId,
    workspaceId,
    type: "direct",
    channelKind,
    participants: sorted,
  };

  const query = { ...base };
  if (linkedStudentId) {
    query.linkedStudentId = new mongoose.Types.ObjectId(linkedStudentId);
  } else {
    query.linkedStudentId = null;
  }

  let conv = await Conversation.findOne(query);
  if (conv) return conv;

  conv = await Conversation.create({
    ...base,
    linkedStudentId: linkedStudentId ? new mongoose.Types.ObjectId(linkedStudentId) : null,
    name: name?.slice(0, 120),
    createdBy,
  });
  return conv;
}
