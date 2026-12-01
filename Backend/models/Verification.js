const mongoose = require("mongoose");
const { KYC_STATUS, KYC_DOC_TYPES } = require("../config/constants");

const verificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true
    },
    fullName: {
      type: String,
      required: [true, "Full name on government ID is required"],
      trim: true
    },
    dob: {
      type: String,
      required: [true, "Date of birth is required"]
    },
    documentType: {
      type: String,
      enum: Object.values(KYC_DOC_TYPES),
      required: [true, "Document type is required"]
    },
    documentNumber: {
      type: String,
      required: [true, "Document number is required"],
      trim: true
    },
    frontImage: {
      type: String,
      required: [true, "Front side photo of ID is required"]
    },
    backImage: {
      type: String,
      default: ""
    },
    selfieImage: {
      type: String,
      default: ""
    },
    status: {
      type: String,
      enum: Object.values(KYC_STATUS),
      default: KYC_STATUS.PENDING,
      index: true
    },
    adminNotes: {
      type: String,
      default: ""
    },
    verifiedAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Verification", verificationSchema);
