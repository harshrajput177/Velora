const mongoose = require("mongoose");

const viewerSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    userName: {
      type: String,
      trim: true,
      default: "Member"
    },
    userPhoto: {
      type: String,
      default: ""
    },
    viewedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const storySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    companion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Companion",
      default: null
    },
    type: {
      type: String,
      enum: ["image", "text"],
      default: "image"
    },
    mediaUrl: {
      type: String,
      default: ""
    },
    text: {
      type: String,
      trim: true,
      maxlength: [500, "Story text cannot exceed 500 characters"],
      default: ""
    },
    bgGradient: {
      type: String,
      default: "linear-gradient(135deg, #e11d48 0%, #9333ea 100%)"
    },
    textColor: {
      type: String,
      default: "#ffffff"
    },
    viewers: {
      type: [viewerSchema],
      default: []
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000)
    }
  },
  {
    timestamps: true
  }
);

// MongoDB TTL index automatically cleans up expired 24h stories
storySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
storySchema.index({ createdAt: -1 });

module.exports = mongoose.model("Story", storySchema);
