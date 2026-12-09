const Review = require("../models/Review");
const Booking = require("../models/Booking");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { emitEvent } = require("../socket");
const { resolveCompanionById } = require("../utils/resolveCompanion");

const resolveCompanion = (companionId) => resolveCompanionById(companionId);

/** -------------------------------------------------------------------
 * POST /api/v1/reviews
 * Protected. Submit a review for a completed booking or friendly meetup.
 * ------------------------------------------------------------------ */
const createReview = asyncHandler(async (req, res) => {
  const { bookingId, companionId, rating, comment, tags = [], activity, categories } = req.body;

  let targetCompanionId = null;
  let resolvedActivity = activity || "Companion Outing";
  let booking = null;

  if (bookingId) {
    booking = await Booking.findById(bookingId);
    if (!booking) throw ApiError.notFound("Booking not found.");
    if (booking.client.toString() !== req.user._id.toString()) {
      throw ApiError.forbidden("You can only review your own bookings.");
    }
    if (booking.isRated) {
      throw ApiError.conflict("You have already reviewed this booking.");
    }
    const existing = await Review.findOne({ booking: booking._id });
    if (existing) throw ApiError.conflict("Review already submitted for this booking.");
    targetCompanionId = booking.companion;
    resolvedActivity = booking.activityName || resolvedActivity;
  } else if (companionId) {
    const companion = await resolveCompanion(companionId);
    if (!companion) throw ApiError.notFound("Companion not found.");
    if (companion.user && companion.user.toString() === req.user._id.toString()) {
      throw ApiError.badRequest("You cannot review your own profile.");
    }
    targetCompanionId = companion._id;
  } else {
    throw ApiError.badRequest("bookingId or companionId is required.");
  }

  const authorName =
    req.user.firstName
      ? `${req.user.firstName} ${req.user.lastName || ""}`.trim()
      : req.user.email?.split("@")[0] || "Velora Member";

  const review = await Review.create({
    booking: booking ? booking._id : undefined,
    client: req.user._id,
    companion: targetCompanionId,
    authorName,
    authorPhoto: req.user.photos?.[0] || "",
    authorRole: req.user.role || "CLIENT",
    activity: resolvedActivity,
    tags: Array.isArray(tags) ? tags : [],
    rating: Number(rating),
    comment: comment.trim(),
    categories: categories || {}
  });

  if (booking) {
    booking.isRated = true;
    await booking.save();
  }

  const updatedCompanion = await Companion.findById(targetCompanionId).lean();
  emitEvent("review:created", {
    review,
    companionId: String(targetCompanionId),
    companion: updatedCompanion
  });
  if (updatedCompanion) {
    emitEvent("companion:updated", updatedCompanion);
  }

  return ApiResponse.created(res, { review, companion: updatedCompanion }, "Review submitted. Thank you for your feedback!");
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
      .populate("client", "email firstName lastName photos")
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
