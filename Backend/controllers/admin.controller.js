const User = require("../models/User");
const Booking = require("../models/Booking");
const Companion = require("../models/Companion");
const Review = require("../models/Review");
const Verification = require("../models/Verification");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");

/** -------------------------------------------------------------------
 * GET /api/v1/admin/dashboard
 * Protected: ADMIN. Platform-wide stats.
 * ------------------------------------------------------------------ */
const getDashboard = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    totalCompanions,
    totalBookings,
    totalReviews,
    pendingKyc,
    revenueStats
  ] = await Promise.all([
    User.countDocuments(),
    Companion.countDocuments(),
    Booking.countDocuments(),
    Review.countDocuments(),
    Verification.countDocuments({ status: "PENDING" }),
    Booking.aggregate([
      { $match: { status: { $in: ["CONFIRMED", "COMPLETED"] } } },
      { $group: { _id: null, totalRevenue: { $sum: "$totalAmount" }, avgBookingValue: { $avg: "$totalAmount" } } }
    ])
  ]);

  return ApiResponse.ok(res, {
    totalUsers,
    totalCompanions,
    totalBookings,
    totalReviews,
    pendingKyc,
    totalRevenue: revenueStats[0]?.totalRevenue || 0,
    avgBookingValue: Math.round(revenueStats[0]?.avgBookingValue || 0)
  }, "Admin dashboard data fetched.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/admin/users
 * Protected: ADMIN. Paginated user list.
 * ------------------------------------------------------------------ */
const getAllUsers = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, role } = req.query;
  const filter = role ? { role } : {};
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    User.countDocuments(filter)
  ]);

  return ApiResponse.ok(
    res,
    { users },
    "Users fetched.",
    { total, page: pageNum, totalPages: Math.ceil(total / limitNum) }
  );
});

module.exports = { getDashboard, getAllUsers };
