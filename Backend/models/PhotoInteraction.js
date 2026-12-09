const mongoose = require("mongoose");

const photoCommentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    userPhoto: {
      type: String,
      default: "",
    },
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 500,
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    replyTo: {
      commentId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },
      userName: {
        type: String,
        trim: true,
        default: "",
      },
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const photoInteractionSchema = new mongoose.Schema(
  {
    companion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Companion",
      required: true,
      index: true,
    },
    photoUrl: {
      type: String,
      required: true,
      trim: true,
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    comments: [photoCommentSchema],
  },
  {
    timestamps: true,
  }
);

photoInteractionSchema.index({ companion: 1, photoUrl: 1 }, { unique: true });

module.exports = mongoose.model("PhotoInteraction", photoInteractionSchema);
