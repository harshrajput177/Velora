const Review = require("../models/Review");
const Booking = require("../models/Booking");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");

/** -------------------------------------------------------------------
 * POST /api/v1/reviews
 * Protected: CLIENT. Submit a review for a completed booking.
 * ------------------------------------------------------------------ */
const createReview = asyncHandler(async (req, res) => {
  const { bookingId, rating, comment, categories } = req.body;

  const booking = await Booking.findById(bookingId);
  if (!booking) throw ApiError.notFound("Booking not found.");

  if (booking.client.toString() !== req.user._id.toString()) {
    throw ApiError.forbidden("You can only review your own bookings.");
  }
  if (booking.status !== "COMPLETED") {
    throw ApiError.badRequest("Reviews can only be submitted for completed bookings.");
  }
  if (booking.isRated) {
    throw ApiError.conflict("You have already reviewed this booking.");
  }

  const existing = await Review.findOne({ booking: booking._id });
  if (existing) throw ApiError.conflict("Review already submitted for this booking.");

  const review = await Review.create({
    booking: booking._id,
    client: req.user._id,
    companion: booking.companion,
    rating: Number(rating),
    comment: comment.trim(),
    categories: categories || {}
  });

  // Mark booking as rated
  booking.isRated = true;
  await booking.save();

  return ApiResponse.created(res, { review }, "Review submitted. Thank you for your feedback!");
});

/** -------------------------------------------------------------------
 * GET /api/v1/reviews/companion/:companionId
 * Public. All reviews for a specific companion.
 * ------------------------------------------------------------------ */
const getCompanionReviews = asyncHandler(async (req, res) => {
  const { companionId } = req.params;
  const { page = 1, limit = 10 } = req.query;

  const isObjectId = /^[a-f\d]{24}$/i.test(companionId);
  const companion = isObjectId
    ? await Companion.findById(companionId)
    : await Companion.findOne({ customId: companionId });

  if (!companion) throw ApiError.notFound("Companion not found.");

  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const [reviews, total] = await Promise.all([
    Review.find({ companion: companion._id })
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate("client", "email")
      .lean(),
    Review.countDocuments({ companion: companion._id })
  ]);

  return ApiResponse.ok(
    res,
    { reviews, companionRating: companion.rating, reviewCount: companion.reviewCount },
    "Reviews fetched.",
    { total, page: pageNum, totalPages: Math.ceil(total / limitNum) }
  );
});

/** -------------------------------------------------------------------
 * GET /api/v1/reviews/my
 * Protected: CLIENT. Reviews submitted by the user.
 * ------------------------------------------------------------------ */
const getMyReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ client: req.user._id })
    .sort({ createdAt: -1 })
    .populate("companion", "firstName photos area")
    .lean();

  return ApiResponse.ok(res, { reviews }, "Your reviews fetched.");
});

/** -------------------------------------------------------------------
 * DELETE /api/v1/reviews/:id
 * Protected: ADMIN only.
 * ------------------------------------------------------------------ */
const deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findByIdAndDelete(req.params.id);
  if (!review) throw ApiError.notFound("Review not found.");
  return ApiResponse.ok(res, null, "Review removed.");
});

module.exports = { createReview, getCompanionReviews, getMyReviews, deleteReview };
