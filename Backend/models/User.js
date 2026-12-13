const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { ROLES, KYC_STATUS } = require("../config/constants");

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, "Email address is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^\S+@\S+\.\S+$/,
        "Please provide a valid email address"
      ],
      index: true
    },
    username: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      minlength: [3, "Username must be at least 3 characters"],
      maxlength: [30, "Username cannot exceed 30 characters"],
      match: [
        /^[a-z0-9._]+$/,
        "Username can only contain letters, numbers, dots and underscores"
      ],
      index: true
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.CLIENT
    },
    firstName: {
      type: String,
      trim: true,
      default: "Member"
    },
    lastName: {
      type: String,
      trim: true,
      default: ""
    },
    phone: {
      type: String,
      trim: true,
      default: ""
    },
    age: {
      type: Number,
      min: [18, "Must be at least 18 years old"],
      default: 24
    },
    dob: {
      type: String,
      default: ""
    },
    gender: {
      type: String,
      enum: ["FEMALE", "MALE", "OTHER"],
      default: "FEMALE"
    },
    state: {
      type: String,
      trim: true,
      default: ""
    },
    city: {
      type: String,
      trim: true,
      default: "Delhi NCR"
    },
    area: {
      type: String,
      trim: true,
      default: "Connaught Place"
    },
    bio: {
      type: String,
      trim: true,
      default: "Velora verified member."
    },
    occupation: {
      type: String,
      trim: true,
      default: "Professional"
    },
    hourlyRate: {
      type: Number,
      default: 0
    },
    availableNow: {
      type: Boolean,
      default: true
    },
    interests: {
      type: [String],
      default: ["Coffee", "Dining", "Walks"]
    },
    photos: {
      type: [String],
      default: [
        "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500"
      ]
    },
    isAdultConfirmed: {
      type: Boolean,
      default: true
    },
    isEmailVerified: {
      type: Boolean,
      default: true
    },
    identityVerified: {
      type: Boolean,
      default: false
    },
    kycStatus: {
      type: String,
      enum: Object.values(KYC_STATUS),
      default: KYC_STATUS.NOT_SUBMITTED
    },
    refreshToken: {
      type: String,
      select: false
    },
    // People (user or companion-profile ids) this member has blocked
    blockedUsers: [{ type: mongoose.Schema.Types.ObjectId }],
    // Explore feedback: "Interested" puts someone's posts first,
    // "Not interested" hides them from Explore
    interestedIn: [{ type: mongoose.Schema.Types.ObjectId }],
    notInterestedIn: [{ type: mongoose.Schema.Types.ObjectId }]
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        delete ret.password;
        delete ret.refreshToken;
        delete ret.__v;
        return ret;
      }
    }
  }
);

// Hash password before saving
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare password
userSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Generate Access Token (15m or 1d)
userSchema.methods.generateAccessToken = function () {
  return jwt.sign(
    {
      id: this._id,
      email: this.email,
      role: this.role
    },
    process.env.JWT_SECRET || "velora_jwt_secret_dev_key_2026_super_secure",
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
};

// Generate Refresh Token
userSchema.methods.generateRefreshToken = function () {
  return jwt.sign(
    { id: this._id },
    process.env.JWT_REFRESH_SECRET || "velora_refresh_secret_key_2026",
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "30d" }
  );
};

module.exports = mongoose.model("User", userSchema);
