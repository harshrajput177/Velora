const Companion = require("../models/Companion");
const User = require("../models/User");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { ROLES } = require("../config/constants");
const { ensureCloudinaryUrl } = require("../services/cloudinaryService");
const { emitEvent } = require("../socket");
const {
  syncMissingUsersToCompanions,
  resolveCompanionById
} = require("../utils/resolveCompanion");

const findCompanionByIdOrCustom = async (id) => resolveCompanionById(id);

/** -------------------------------------------------------------------
 * GET /api/v1/companions
 * Public. Paginated list with gender/area/available/search filters.
 * ------------------------------------------------------------------ */
const getAllCompanions = asyncHandler(async (req, res) => {
  await syncMissingUsersToCompanions();

  const {
    page = 1,
    limit = 12,
    gender,
    area,
    availableNow,
    minRate,
    maxRate,
    search,
    sortBy = "rating"
  } = req.query;

  const filter = {};
  if (gender && gender !== "ALL") filter.gender = gender.toUpperCase();
  if (area && area !== "ALL") filter.area = { $regex: area, $options: "i" };
  if (availableNow === "true") filter.availableNow = true;
  if (minRate || maxRate) {
    filter.hourlyRate = {};
    if (minRate) filter.hourlyRate.$gte = Number(minRate);
    if (maxRate) filter.hourlyRate.$lte = Number(maxRate);
  }
  if (search) {
    filter.$text = { $search: search };
  }

  const sortOptions = {
    rating: { rating: -1 },
    priceLow: { hourlyRate: 1 },
    priceHigh: { hourlyRate: -1 },
    nearest: { distanceKm: 1 },
    newest: { createdAt: -1 }
  };
  const sort = sortOptions[sortBy] || { rating: -1 };

  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);
  const skip = (pageNum - 1) * limitNum;

  const [companions, total] = await Promise.all([
    Companion.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .select("-__v")
      .lean(),
    Companion.countDocuments(filter)
  ]);

  return ApiResponse.ok(
    res,
    { companions },
    "Companions fetched successfully.",
    {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum)
    }
  );
});

/** -------------------------------------------------------------------
 * GET /api/v1/companions/available-now
 * Public. Only available companions, quick filter.
 * ------------------------------------------------------------------ */
const getAvailableNow = asyncHandler(async (req, res) => {
  await syncMissingUsersToCompanions();

  const companions = await Companion.find({ availableNow: true })
    .sort({ rating: -1 })
    .limit(20)
    .select("-__v")
    .lean();

  return ApiResponse.ok(res, { companions }, "Available companions fetched.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/companions/:id
 * Public. Single companion by MongoDB _id or customId.
 * ------------------------------------------------------------------ */
const getCompanionById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const companionDoc = await resolveCompanionById(id);
  const companion = companionDoc ? companionDoc.toObject() : null;

  if (!companion) {
    throw ApiError.notFound(`Companion with id '${id}' not found.`);
  }

  return ApiResponse.ok(res, { companion }, "Companion profile fetched.");
});

/** -------------------------------------------------------------------
 * POST /api/v1/companions
 * Protected: ADMIN. Create a new companion profile.
 * ------------------------------------------------------------------ */
const createCompanion = asyncHandler(async (req, res) => {
  const {
    firstName, lastName, age, gender, city, area, bio, occupation,
    hourlyRate, interests, companionActivities, photos, availableNow,
    distanceKm, rating, reviewCount, voiceIntro, customId
  } = req.body;

  const companion = await Companion.create({
    firstName, lastName, age, gender,
    city: city || "Delhi NCR",
    area, bio, occupation, hourlyRate,
    interests: interests || [],
    companionActivities: companionActivities || [],
    photos: photos || [],
    availableNow: availableNow !== undefined ? availableNow : true,
    distanceKm: distanceKm || 1.5,
    rating: rating || 4.9,
    reviewCount: reviewCount || 1,
    voiceIntro: voiceIntro || {},
    customId: customId || null,
    idProofVerified: true
  });

  return ApiResponse.created(res, { companion }, "Companion profile created successfully.");
});

/** -------------------------------------------------------------------
 * PATCH /api/v1/companions/:id
 * Protected: ADMIN or the companion's own user.
 * ------------------------------------------------------------------ */
const updateCompanion = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const isObjectId = /^[a-f\d]{24}$/i.test(id);
  const companion = isObjectId
    ? await Companion.findById(id)
    : await Companion.findOne({ customId: id });

  if (!companion) throw ApiError.notFound("Companion not found.");

  // Allow if ADMIN or the companion's own linked user
  const isAdmin = req.user.role === ROLES.ADMIN;
  const isOwner =
    companion.user && companion.user.toString() === req.user._id.toString();

  if (!isAdmin && !isOwner) {
    throw ApiError.forbidden("You can only update your own companion profile.");
  }

  const allowedFields = [
    "bio", "occupation", "hourlyRate", "availableNow",
    "interests", "companionActivities", "photos", "voiceIntro",
    "area", "city", "coordinates"
  ];

  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      companion[field] = req.body[field];
    }
  });

  await companion.save();

  emitEvent("companion:updated", companion.toObject());

  return ApiResponse.ok(res, { companion }, "Companion profile updated.");
});

/** -------------------------------------------------------------------
 * DELETE /api/v1/companions/:id
 * Protected: ADMIN only.
 * ------------------------------------------------------------------ */
const deleteCompanion = asyncHandler(async (req, res) => {
  const companion = await Companion.findByIdAndDelete(req.params.id);
  if (!companion) throw ApiError.notFound("Companion not found.");
  emitEvent("companion:deleted", { id: req.params.id });
  return ApiResponse.ok(res, null, "Companion profile deleted.");
});

/** -------------------------------------------------------------------
 * POST /api/v1/companions/:id/photos
 * Protected: Companion or Admin. Add photo URL (auto-uploads base64 to Cloudinary).
 * ------------------------------------------------------------------ */
const addPhoto = asyncHandler(async (req, res) => {
  const { photoUrl } = req.body;
  if (!photoUrl) throw ApiError.badRequest("photoUrl is required.");

  const companion = await findCompanionByIdOrCustom(req.params.id);
  if (!companion) throw ApiError.notFound("Companion not found.");

  if (companion.photos.length >= 10) {
    throw ApiError.badRequest("Maximum 10 photos allowed per companion.");
  }

  const resolvedUrl = await ensureCloudinaryUrl(photoUrl, "companions");
  companion.photos.push(resolvedUrl);
  await companion.save();

  emitEvent("companion:updated", companion.toObject());

  return ApiResponse.ok(res, { photos: companion.photos, companion }, "Photo added successfully.");
});

/** -------------------------------------------------------------------
 * DELETE /api/v1/companions/:id/photos/:photoIndex
 * Protected: Companion or Admin. Remove photo by index.
 * ------------------------------------------------------------------ */
const deletePhoto = asyncHandler(async (req, res) => {
  const companion = await findCompanionByIdOrCustom(req.params.id);
  if (!companion) throw ApiError.notFound("Companion not found.");

  const idx = parseInt(req.params.photoIndex);
  if (isNaN(idx) || idx < 0 || idx >= companion.photos.length) {
    throw ApiError.badRequest("Invalid photo index.");
  }
  if (companion.photos.length <= 1) {
    throw ApiError.badRequest("Cannot delete the only photo. Upload another first.");
  }

  companion.photos.splice(idx, 1);
  await companion.save();

  emitEvent("companion:updated", companion.toObject());

  return ApiResponse.ok(res, { photos: companion.photos, companion }, "Photo deleted.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/companions/moments
 * Public. Live photo drops derived from real companions in MongoDB.
 * ------------------------------------------------------------------ */
const getCompanionMoments = asyncHandler(async (req, res) => {
  await syncMissingUsersToCompanions();

  const companions = await Companion.find({})
    .sort({ availableNow: -1, updatedAt: -1 })
    .limit(12)
    .lean();

  const moments = companions.map((c) => {
    const mainPhoto = c.photos?.[1] || c.photos?.[0] || "";
    const firstActivity = c.companionActivities?.[0] || "Coffee & Conversation";
    const category = firstActivity.toLowerCase().includes("shop")
      ? "shopping"
      : firstActivity.toLowerCase().includes("movie")
      ? "movie"
      : firstActivity.toLowerCase().includes("dinner") || firstActivity.toLowerCase().includes("food")
      ? "dinner"
      : firstActivity.toLowerCase().includes("event") || firstActivity.toLowerCase().includes("music")
      ? "event"
      : "coffee";

    return {
      id: `moment-${c._id}`,
      companionId: c._id,
      customId: c.customId,
      name: c.firstName,
      gender: c.gender,
      avatar: c.photos?.[0] || "",
      photo: mainPhoto,
      caption: c.bio,
      location: `${c.area}, ${c.city}`,
      activity: firstActivity,
      activityId: category,
      time: c.availableNow ? "Active now" : "Recently online",
      rate: c.hourlyRate,
      likes: Math.max(12, (c.reviewCount || 1) * 7),
      category,
      companion: c
    };
  });

  return ApiResponse.ok(res, { moments }, "Live companion moments fetched.");
});

module.exports = {
  getAllCompanions,
  getAvailableNow,
  getCompanionById,
  createCompanion,
  updateCompanion,
  deleteCompanion,
  addPhoto,
  deletePhoto,
  getCompanionMoments
};
