const mongoose = require("mongoose");

/**
 * A connect between two people (like a mutual follow).
 * One document per pair: `pending` while the request waits, `accepted` once
 * the recipient says yes. Declining or removing deletes the document.
 */
const connectionSchema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    status: {
      type: String,
      enum: ["pending", "accepted"],
      default: "pending"
    },
    acceptedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

connectionSchema.index({ requester: 1, recipient: 1 }, { unique: true });
connectionSchema.index({ recipient: 1, status: 1, createdAt: -1 });
connectionSchema.index({ requester: 1, status: 1 });

module.exports = mongoose.model("Connection", connectionSchema);
