const Wallet = require("../models/Wallet");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { TRANSACTION_TYPES } = require("../config/constants");

/** -------------------------------------------------------------------
 * GET /api/v1/wallet
 * Protected. Get own wallet balance + recent transactions.
 * ------------------------------------------------------------------ */
const getWallet = asyncHandler(async (req, res) => {
  const wallet = await Wallet.findOne({ user: req.user._id }).lean();
  if (!wallet) throw ApiError.notFound("Wallet not found. Please contact support.");

  // Return last 20 transactions (most recent first)
  const transactions = [...(wallet.transactions || [])].reverse().slice(0, 20);

  return ApiResponse.ok(res, {
    balance: wallet.balance,
    escrowLocked: wallet.escrowLocked,
    currency: wallet.currency,
    transactions
  }, "Wallet data fetched.");
});

/** -------------------------------------------------------------------
 * POST /api/v1/wallet/add-funds
 * Protected. Simulate adding funds (top-up). In production: Razorpay webhook.
 * ------------------------------------------------------------------ */
const addFunds = asyncHandler(async (req, res) => {
  const { amount } = req.body;
  if (!amount || isNaN(amount) || amount < 100) {
    throw ApiError.badRequest("Minimum top-up amount is ₹100.");
  }

  const wallet = await Wallet.findOne({ user: req.user._id });
  if (!wallet) throw ApiError.notFound("Wallet not found.");

  wallet.balance += Number(amount);
  wallet.transactions.push({
    type: TRANSACTION_TYPES.CREDIT,
    amount: Number(amount),
    description: "Wallet top-up",
    referenceId: `TOPUP-${Date.now()}`
  });

  await wallet.save();

  return ApiResponse.ok(res, {
    balance: wallet.balance,
    added: Number(amount)
  }, `₹${amount} added to your Velora wallet.`);
});

/** -------------------------------------------------------------------
 * GET /api/v1/wallet/transactions
 * Protected. Full paginated transaction history.
 * ------------------------------------------------------------------ */
const getTransactions = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const wallet = await Wallet.findOne({ user: req.user._id }).lean();
  if (!wallet) throw ApiError.notFound("Wallet not found.");

  const all = [...(wallet.transactions || [])].reverse();
  const total = all.length;
  const transactions = all.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  return ApiResponse.ok(
    res,
    { transactions },
    "Transaction history fetched.",
    { total, page: pageNum, totalPages: Math.ceil(total / limitNum) }
  );
});

module.exports = { getWallet, addFunds, getTransactions };
