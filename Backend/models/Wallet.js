const mongoose = require("mongoose");
const { TRANSACTION_TYPES } = require("../config/constants");

const transactionSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      default: () => `TXN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`
    },
    type: {
      type: String,
      enum: Object.values(TRANSACTION_TYPES),
      required: true
    },
    amount: {
      type: Number,
      required: true
    },
    description: {
      type: String,
      required: true
    },
    referenceId: {
      type: String,
      default: ""
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);

const walletSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true
    },
    balance: {
      type: Number,
      default: 0,
      min: [0, "Wallet balance cannot be negative"]
    },
    escrowLocked: {
      type: Number,
      default: 0,
      min: [0, "Escrow balance cannot be negative"]
    },
    currency: {
      type: String,
      default: "INR"
    },
    transactions: [transactionSchema]
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Wallet", walletSchema);
