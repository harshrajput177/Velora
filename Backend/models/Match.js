const mongoose = require("mongoose");

const matchSchema = new mongoose.Schema(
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
      required: true
    }
  },
  { timestamps: true }
);

matchSchema.index({ user: 1, companion: 1 }, { unique: true });

module.exports = mongoose.model("Match", matchSchema);
