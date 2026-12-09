const Booking = require("../models/Booking");
const Companion = require("../models/Companion");
const User = require("../models/User");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { BOOKING_STATUS, ROLES } = require("../config/constants");
const { emitEvent } = require("../socket");
const { resolveCompanionById } = require("../utils/resolveCompanion");

/** -------------------------------------------------------------------
 * POST /api/v1/bookings
 * Protected: CLIENT. Create a new booking.
 * ------------------------------------------------------------------ */
const createBooking = asyncHandler(async (req, res) => {
  const {
    companionId, date, time, durationHours,
    activityName, activityId, venue, notes,
    paymentMethod, totalAmount
  } = req.body;

  // Validate companion exists (supports Companion _id, customId, or User _id)
  const companion = await resolveCompanionById(companionId);

  if (!companion) throw ApiError.notFound("Companion not found.");
  if (companion.user && companion.user.toString() === req.user._id.toString()) {
    throw ApiError.badRequest("You cannot book your own profile.");
  }
  if (!companion.availableNow) {
    throw ApiError.badRequest(`${companion.firstName} is currently not available for new bookings.`);
  }

  const booking = await Booking.create({
    client: req.user._id,
    companion: companion._id,
    companionName: companion.firstName,
    companionPhoto: companion.photos?.[0] || "",
    companionRate: companion.hourlyRate,
    companionArea: companion.area,
    date,
    time,
    durationHours: Number(durationHours),
    activityName,
    activityId: activityId || "general",
    venue,
    notes: notes || "",
    paymentMethod: paymentMethod || "Direct Cash/UPI in Hand",
    totalAmount: Number(totalAmount),
    status: BOOKING_STATUS.CONFIRMED
  });

  emitEvent("booking:created", booking.toObject(), `user:${req.user._id}`);
  if (companion.user) {
    emitEvent("booking:created", booking.toObject(), `user:${companion.user}`);
  }

  return ApiResponse.created(res, { booking }, "Booking confirmed! Your companion outing is set.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/bookings
 * Protected. CLIENT → their bookings. ADMIN → all.
 * ------------------------------------------------------------------ */
const getMyBookings = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;

  const filter =
    req.user.role === ROLES.ADMIN ? {} : { client: req.user._id };

  if (status && status !== "ALL") filter.status = status.toUpperCase();

  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate("companion", "firstName photos area hourlyRate rating")
      .lean(),
    Booking.countDocuments(filter)
  ]);

  return ApiResponse.ok(
    res,
    { bookings },
    "Bookings fetched.",
    { total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum) }
  );
});

/** -------------------------------------------------------------------
 * GET /api/v1/bookings/:id
 * Protected. Owner or Admin.
 * ------------------------------------------------------------------ */
const getBookingById = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate("client", "email")
    .populate("companion", "firstName photos area hourlyRate rating")
    .lean();

  if (!booking) throw ApiError.notFound("Booking not found.");

  const isOwner = booking.client?._id?.toString() === req.user._id.toString();
  const isAdmin = req.user.role === ROLES.ADMIN;
  if (!isOwner && !isAdmin) throw ApiError.forbidden("Access denied.");

  return ApiResponse.ok(res, { booking }, "Booking details fetched.");
});

/** -------------------------------------------------------------------
 * PATCH /api/v1/bookings/:id/status
 * Protected: ADMIN. Change booking status.
 * ------------------------------------------------------------------ */
const updateBookingStatus = asyncHandler(async (req, res) => {
  const { status, cancellationReason } = req.body;
  if (!status || !Object.values(BOOKING_STATUS).includes(status)) {
    throw ApiError.badRequest(`Invalid status. Must be one of: ${Object.values(BOOKING_STATUS).join(", ")}`);
  }

  const booking = await Booking.findById(req.params.id);
  if (!booking) throw ApiError.notFound("Booking not found.");

  booking.status = status;
  if (cancellationReason) booking.cancellationReason = cancellationReason;
  await booking.save();

  return ApiResponse.ok(res, { booking }, `Booking status updated to ${status}.`);
});

/** -------------------------------------------------------------------
 * DELETE /api/v1/bookings/:id
 * Protected: CLIENT (cancel own) or ADMIN.
 * ------------------------------------------------------------------ */
const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw ApiError.notFound("Booking not found.");

  const isOwner = booking.client.toString() === req.user._id.toString();
  const isAdmin = req.user.role === ROLES.ADMIN;
  if (!isOwner && !isAdmin) throw ApiError.forbidden("You cannot cancel this booking.");

  if (booking.status === BOOKING_STATUS.COMPLETED) {
    throw ApiError.badRequest("Cannot cancel a completed booking.");
  }

  booking.status = BOOKING_STATUS.CANCELLED;
  booking.cancellationReason = req.body.reason || "Cancelled by user";
  await booking.save();

  emitEvent("booking:updated", booking.toObject(), `user:${booking.client}`);

  return ApiResponse.ok(res, { booking }, "Booking cancelled successfully.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/bookings/stats
 * Protected: CLIENT. Quick dashboard stats.
 * ------------------------------------------------------------------ */
const getBookingStats = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const [upcoming, completed, totalSpent] = await Promise.all([
    Booking.countDocuments({ client: userId, status: { $in: ["CONFIRMED", "IN_PROGRESS"] } }),
    Booking.countDocuments({ client: userId, status: "COMPLETED" }),
    Booking.aggregate([
      { $match: { client: userId, status: { $in: ["CONFIRMED", "COMPLETED"] } } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } }
    ])
  ]);

  return ApiResponse.ok(res, {
    upcoming,
    completed,
    estimatedRental: totalSpent[0]?.total || 0
  }, "Booking stats fetched.");
});

module.exports = {
  createBooking,
  getMyBookings,
  getBookingById,
  updateBookingStatus,
  cancelBooking,
  getBookingStats
};
