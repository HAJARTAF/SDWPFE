import mongoose from "mongoose";

/**
 * Message — one entry in a Conversation thread.
 *
 * Attachments are stored as metadata only (URL + content type + size).
 * The actual file upload + storage is out of scope here; the controller
 * accepts presigned URLs / blob references and persists them as-is.
 *
 * Read receipts are kept simple: `readBy` is the set of user IDs who've
 * seen the message. The conversation list endpoint diffs this against
 * each user's participant list to compute unread counts.
 */

const attachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    name: { type: String, required: true },
    contentType: String,
    size: Number,
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    parentMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    mentionedUserIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    pinned: { type: Boolean, default: false },
    pinnedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    content: {
      type: String,
      required: function () {
        return !this.attachments || this.attachments.length === 0;
      },
      trim: true,
      maxlength: 5000,
    },
    attachments: { type: [attachmentSchema], default: [] },
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    editedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Primary query: "give me the last N messages of conversation X, newest first"
messageSchema.index({ conversationId: 1, createdAt: -1 });

messageSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const Message = mongoose.model("Message", messageSchema);
