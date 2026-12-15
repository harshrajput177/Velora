const mongoose = require("mongoose");

// Snapchat-style retention:
//  - a message is deleted 24 hours after the other person has seen it
//  - a message nobody has opened is deleted after 30 days
//  - a message either person saved in the chat is kept until it's unsaved
const SEEN_TTL_MS = 24 * 60 * 60 * 1000;
const UNSEEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const messageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    text: {
      type: String,
      default: "",
      trim: true
    },
    mediaUrl: {
      type: String,
      default: ""
    },
    mediaType: {
      type: String,
      enum: ["text", "image", "moment"],
      default: "text"
    },
    isEphemeral: {
      type: Boolean,
      default: false
    },
    ephemeralDuration: {
      type: Number,
      default: 0
    },
    snapViewed: {
      type: Boolean,
      default: false
    },
    snapViewedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],
    attachments: {
      type: [String],
      default: []
    },
    isRead: {
      type: Boolean,
      default: false
    },
    seenAt: {
      type: Date,
      default: null
    },
    savedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],
    // null = kept (saved). MongoDB's TTL monitor removes the document after this time.
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + UNSEEN_TTL_MS)
    }
  },
  {
    timestamps: true
  }
);

messageSchema.index({ conversation: 1, createdAt: 1 });
messageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Message = mongoose.model("Message", messageSchema);
Message.SEEN_TTL_MS = SEEN_TTL_MS;
Message.UNSEEN_TTL_MS = UNSEEN_TTL_MS;

module.exports = Message;
