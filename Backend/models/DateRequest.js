const mongoose = require("mongoose");
const { DATE_REQUEST_STATUS } = require("../config/constants");

const dateRequestSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    companion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Companion",
      required: true,
      index: true
    },
    date: {
      type: String,
      required: [true, "Date is required"]
    },
    time: {
      type: String,
      required: [true, "Time is required"]
    },
    location: {
      type: String,
      required: [true, "Venue or location is required"]
    },
    message: {
      type: String,
      default: ""
    },
    status: {
      type: String,
      enum: Object.values(DATE_REQUEST_STATUS),
      default: DATE_REQUEST_STATUS.PENDING,
      index: true
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("DateRequest", dateRequestSchema);
