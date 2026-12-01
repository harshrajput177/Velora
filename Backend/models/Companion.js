const mongoose = require("mongoose");
const { GENDERS } = require("../config/constants");

const companionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      sparse: true
    },
    customId: {
      type: String,
      unique: true,
      sparse: true,
      index: true
    },
    firstName: {
      type: String,
      required: [true, "First name is required"],
      trim: true
    },
    lastName: {
      type: String,
      trim: true,
      default: ""
    },
    age: {
      type: Number,
      required: [true, "Age is required"],
      min: [18, "Companion must be at least 18 years old"]
    },
    gender: {
      type: String,
      enum: Object.values(GENDERS),
      required: [true, "Gender is required"]
    },
    city: {
      type: String,
      required: [true, "City is required"],
      default: "Delhi NCR",
      trim: true
    },
    area: {
      type: String,
      required: [true, "Area is required"],
      trim: true
    },
    bio: {
      type: String,
      required: [true, "Bio is required"],
      maxlength: [1000, "Bio cannot exceed 1000 characters"]
    },
    occupation: {
      type: String,
      default: "Professional Social Companion",
      trim: true
    },
    hourlyRate: {
      type: Number,
      required: [true, "Hourly rate is required"],
      min: [100, "Hourly rate cannot be less than 100 INR"]
    },
    availableNow: {
      type: Boolean,
      default: true,
      index: true
    },
    interests: {
      type: [String],
      default: []
    },
    companionActivities: {
      type: [String],
      default: []
    },
    photos: {
      type: [String],
      validate: {
        validator: (v) => Array.isArray(v) && v.length > 0,
        message: "Companion must have at least one photo"
      }
    },
    rating: {
      type: Number,
      default: 4.9,
      min: 1,
      max: 5
    },
    reviewCount: {
      type: Number,
      default: 1
    },
    distanceKm: {
      type: Number,
      default: 1.5
    },
    coordinates: {
      latitude: { type: Number, default: 28.4595 },
      longitude: { type: Number, default: 77.0266 }
    },
    voiceIntro: {
      durationSec: { type: Number, default: 8 },
      text: { type: String, default: "" },
      pitch: { type: Number, default: 1.1 },
      rate: { type: Number, default: 0.95 },
      accent: { type: String, default: "Warm & Charming" },
      language: { type: String, default: "English & Hindi" },
      audioUrl: { type: String, default: "" }
    },
    idProofVerified: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Virtual for formatted full name
companionSchema.virtual("fullName").get(function () {
  return `${this.firstName} ${this.lastName}`.trim();
});

// Text index for search across name, bio, area, interests
companionSchema.index({
  firstName: "text",
  lastName: "text",
  bio: "text",
  area: "text",
  city: "text"
});

module.exports = mongoose.model("Companion", companionSchema);
