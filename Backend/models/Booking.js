const mongoose = require("mongoose");
const { BOOKING_STATUS, PAYMENT_METHODS } = require("../config/constants");

const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      unique: true,
      index: true
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Client reference is required"],
      index: true
    },
    companion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Companion",
      required: [true, "Companion reference is required"],
      index: true
    },
    companionName: { type: String, required: true },
    companionPhoto: { type: String, default: "" },
    companionRate: { type: Number, required: true },
    companionArea: { type: String, default: "" },
    date: {
      type: String,
      required: [true, "Booking date is required"]
    },
    time: {
      type: String,
      required: [true, "Booking time is required"]
    },
    durationHours: {
      type: Number,
      required: [true, "Duration in hours is required"],
      min: [1, "Minimum duration is 1 hour"],
      max: [12, "Maximum duration is 12 hours"]
    },
    activityName: {
      type: String,
      required: [true, "Activity name is required"]
    },
    activityId: {
      type: String,
      default: "general"
    },
    venue: {
      type: String,
      required: [true, "Meeting venue is required"]
    },
    notes: {
      type: String,
      default: ""
    },
    totalAmount: {
      type: Number,
      required: [true, "Total amount is required"]
    },
    paymentMethod: {
      type: String,
      enum: Object.values(PAYMENT_METHODS),
      default: PAYMENT_METHODS.CASH_IN_HAND
    },
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.CONFIRMED,
      index: true
    },
    isRated: {
      type: Boolean,
      default: false
    },
    safeTrackCode: {
      type: String,
      default: () => Math.floor(100000 + Math.random() * 900000).toString()
    },
    cancellationReason: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Auto-generate booking ID (e.g. BK-8492) before save if not present
bookingSchema.pre("save", function (next) {
  if (!this.bookingId) {
    this.bookingId = `BK-${Math.floor(1000 + Math.random() * 9000)}`;
  }
  next();
});

module.exports = mongoose.model("Booking", bookingSchema);
