const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      sparse: true
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    companion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Companion",
      required: true,
      index: true
    },
    authorName: {
      type: String,
      trim: true,
      default: "Velora Member"
    },
    authorPhoto: {
      type: String,
      default: ""
    },
    authorRole: {
      type: String,
      default: "CLIENT"
    },
    activity: {
      type: String,
      default: "Companion Outing"
    },
    tags: {
      type: [String],
      default: []
    },
    rating: {
      type: Number,
      required: [true, "Rating is required"],
      min: [1, "Rating cannot be less than 1"],
      max: [5, "Rating cannot exceed 5"]
    },
    comment: {
      type: String,
      required: [true, "Review comment is required"],
      maxlength: [500, "Comment cannot exceed 500 characters"]
    },
    categories: {
      punctuality: { type: Number, default: 5 },
      politeness: { type: Number, default: 5 },
      conversation: { type: Number, default: 5 },
      vibe: { type: Number, default: 5 }
    }
  },
  {
    timestamps: true
  }
);

// After saving a review, recalculate the companion's average rating & review count
reviewSchema.post("save", async function () {
  const Companion = mongoose.model("Companion");
  const stats = await this.constructor.aggregate([
    { $match: { companion: this.companion } },
    {
      $group: {
        _id: "$companion",
        avgRating: { $avg: "$rating" },
        count: { $sum: 1 }
      }
    }
  ]);

  if (stats.length > 0) {
    await Companion.findByIdAndUpdate(this.companion, {
      rating: parseFloat(stats[0].avgRating.toFixed(2)),
      reviewCount: stats[0].count
    });
  }
});

module.exports = mongoose.model("Review", reviewSchema);
