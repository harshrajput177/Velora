const Companion = require("../models/Companion");
const PhotoInteraction = require("../models/PhotoInteraction");
const User = require("../models/User");
const Wallet = require("../models/Wallet");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { ROLES } = require("../config/constants");
const { ensureCloudinaryUrl } = require("../services/cloudinaryService");
const { emitEvent } = require("../socket");
const { companionVisibilityFilter, companionKeys, isBlockedBetween } = require("../utils/social");
const {
  syncMissingUsersToCompanions,
  resolveCompanionById
} = require("../utils/resolveCompanion");

const findCompanionByIdOrCustom = async (id) => resolveCompanionById(id);

const enrichWithPremium = async (companions) => {
  const userIds = companions.map((c) => c.user).filter(Boolean);
  if (!userIds.length) return companions;
  const now = new Date();
  const wallets = await Wallet.find({
    user: { $in: userIds },
    "subscription.active": true
  }).select("user subscription.planId subscription.active subscription.expiresAt").lean();
  const walletMap = new Map();
  wallets.forEach((w) => {
    if (w.subscription?.active && w.subscription.expiresAt > now) {
      walletMap.set(String(w.user), w.subscription.planId || "gold");
    }
  });
  return companions.map((c) => {
    const plan = c.user ? walletMap.get(String(c.user)) : null;
    return { ...c, isPremium: Boolean(plan), premiumPlan: plan || null };
  });
};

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

  const filter = { ...(await companionVisibilityFilter(req.user)) };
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

  const [rawCompanions, total] = await Promise.all([
    Companion.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .select("-__v")
      .lean(),
    Companion.countDocuments(filter)
  ]);

  const companions = await enrichWithPremium(rawCompanions);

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

  const filter = { availableNow: true, ...(await companionVisibilityFilter(req.user)) };

  const rawCompanions = await Companion.find(filter)
    .sort({ rating: -1 })
    .limit(20)
    .select("-__v")
    .lean();

  const companions = await enrichWithPremium(rawCompanions);

  return ApiResponse.ok(res, { companions }, "Available companions fetched.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/companions/:id
 * Public. Single companion by MongoDB _id or customId.
 * ------------------------------------------------------------------ */
const getCompanionById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const companionDoc = await resolveCompanionById(id);
  const raw = companionDoc ? companionDoc.toObject() : null;

  if (!raw) {
    throw ApiError.notFound(`Companion with id '${id}' not found.`);
  }

  // a blocked profile looks like it doesn't exist, both ways
  if (await isBlockedBetween(req.user, companionKeys(raw))) {
    throw ApiError.notFound(`Companion with id '${id}' not found.`);
  }

  const [companion] = await enrichWithPremium([raw]);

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

  const filter = await companionVisibilityFilter(req.user);
  const companions = await Companion.find(filter)
    .sort({ availableNow: -1, updatedAt: -1 })
    .limit(16)
    .lean();

  const companionIds = companions.map((c) => c._id);
  const interactionDocs = companionIds.length
    ? await PhotoInteraction.find({ companion: { $in: companionIds } }).lean()
    : [];

  const currentUserId = req.user?._id ? String(req.user._id) : null;
  const serializedList = await serializeInteractionsBatch(interactionDocs, currentUserId);
  const interactionMap = new Map();
  serializedList.forEach((item) => {
    interactionMap.set(`${item.companionId}::${item.photoUrl}`, item);
  });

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

    const realInteraction = interactionMap.get(`${String(c._id)}::${mainPhoto}`);

    return {
      id: `moment-${c._id}`,
      companionId: String(c._id),
      customId: c.customId,
      name: c.firstName,
      gender: c.gender,
      avatar: c.photos?.[0] || "",
      photo: mainPhoto,
      photoUrl: mainPhoto,
      caption: c.bio,
      location: `${c.area}, ${c.city}`,
      activity: firstActivity,
      activityId: category,
      time: c.availableNow ? "Active now" : "Recently online",
      rate: c.hourlyRate,
      likes: realInteraction?.likesCount ?? 0,
      likesCount: realInteraction?.likesCount ?? 0,
      likedByMe: realInteraction?.likedByMe ?? false,
      likedUsers: realInteraction?.likedUsers ?? [],
      commentsCount: realInteraction?.comments?.length ?? 0,
      comments: realInteraction?.comments ?? [],
      category,
      companion: c
    };
  });

  return ApiResponse.ok(res, { moments }, "Live companion moments fetched.");
});

const serializeInteraction = (doc, currentUserId, userMap = new Map()) => {
  const likes = (doc.likes || []).map((id) => String(id));
  const likedUsers = likes
    .map((uid) => userMap.get(uid))
    .filter(Boolean);

  const comments = (doc.comments || []).map((c) => {
    const cLikes = (c.likes || []).map((id) => String(id));
    return {
      _id: c._id,
      user: String(c.user),
      userName: c.userName,
      userPhoto: c.userPhoto || "",
      text: c.text,
      likesCount: cLikes.length,
      likedByMe: currentUserId ? cLikes.includes(String(currentUserId)) : false,
      likes: cLikes,
      replyTo: c.replyTo?.userName
        ? { commentId: c.replyTo.commentId ? String(c.replyTo.commentId) : null, userName: c.replyTo.userName }
        : null,
      createdAt: c.createdAt,
    };
  });

  return {
    companionId: String(doc.companion),
    photoUrl: doc.photoUrl,
    likesCount: likes.length,
    likedByMe: currentUserId ? likes.includes(String(currentUserId)) : false,
    likes,
    likedUsers,
    commentsCount: comments.length,
    comments,
  };
};

const serializeInteractionsBatch = async (docs, currentUserId) => {
  if (!Array.isArray(docs) || docs.length === 0) return [];

  const allUserIds = new Set();
  docs.forEach((doc) => {
    (doc.likes || []).forEach((id) => allUserIds.add(String(id)));
  });

  const userMap = new Map();
  if (allUserIds.size > 0) {
    const users = await User.find({ _id: { $in: Array.from(allUserIds) } })
      .select("firstName lastName email photos")
      .lean();
    users.forEach((u) => {
      const displayName =
        [u.firstName, u.lastName].filter(Boolean).join(" ").trim() ||
        u.firstName ||
        u.email?.split("@")[0] ||
        "Velora Member";
      userMap.set(String(u._id), {
        _id: String(u._id),
        name: displayName,
        firstName: u.firstName || displayName,
        photo: u.photos?.[0] || "",
      });
    });
  }

  return docs.map((doc) => serializeInteraction(doc, currentUserId, userMap));
};

/** -------------------------------------------------------------------
 * GET /api/v1/companions/:id/photo-interactions
 * Public (optional auth). Returns likes & comments per photo.
 * ------------------------------------------------------------------ */
const getPhotoInteractions = asyncHandler(async (req, res) => {
  const companion = await findCompanionByIdOrCustom(req.params.id);
  if (!companion) throw ApiError.notFound("Companion not found.");

  const docs = await PhotoInteraction.find({ companion: companion._id }).lean();
  const currentUserId = req.user?._id ? String(req.user._id) : null;
  const interactions = await serializeInteractionsBatch(docs, currentUserId);

  return ApiResponse.ok(
    res,
    { companionId: String(companion._id), interactions },
    "Photo interactions fetched."
  );
});

const mongoose = require("mongoose");
const isObjectId = (v) => mongoose.Types.ObjectId.isValid(String(v || "")) && /^[a-f\d]{24}$/i.test(String(v));

/**
 * Runs an upsert on a photo's interaction doc. Two people acting on a photo that
 * has no doc yet can both try to insert it; the unique index lets one win and
 * the other retries as a normal update.
 */
const upsertInteraction = async (filter, update) => {
  const opts = { upsert: true, returnDocument: "after", setDefaultsOnInsert: true };
  try {
    return await PhotoInteraction.findOneAndUpdate(filter, update, opts).lean();
  } catch (err) {
    if (err?.code !== 11000) throw err;
    return PhotoInteraction.findOneAndUpdate(filter, update, { ...opts, upsert: false }).lean();
  }
};

/**
 * Sends the fresh counts to everyone (without anyone's personal "liked by me",
 * which each app works out from the `likes` list) and returns the caller's view.
 */
const publishInteraction = async (doc, userId) => {
  const [mine, shared] = await Promise.all([
    serializeInteractionsBatch([doc], userId),
    serializeInteractionsBatch([doc], null)
  ]);
  emitEvent("photo:updated", shared[0]);
  return mine[0];
};

const assertPhotoOnProfile = (companion, photoUrl) => {
  if (!photoUrl) throw ApiError.badRequest("photoUrl is required.");
  if (!Array.isArray(companion.photos) || !companion.photos.includes(photoUrl)) {
    throw ApiError.notFound("Photo not found on this profile.");
  }
};

/** -------------------------------------------------------------------
 * POST /api/v1/companions/:id/photos/like
 * Protected. Toggles like on a specific companion photo.
 * ------------------------------------------------------------------ */
const togglePhotoLike = asyncHandler(async (req, res) => {
  const companion = await findCompanionByIdOrCustom(req.params.id);
  if (!companion) throw ApiError.notFound("Companion not found.");
  if (await isBlockedBetween(req.user, companionKeys(companion))) {
    throw ApiError.forbidden("You can't interact with this profile.");
  }

  const photoUrl = String(req.body?.photoUrl || "").trim();
  assertPhotoOnProfile(companion, photoUrl);

  const key = { companion: companion._id, photoUrl };
  const uid = req.user._id;

  // already liked → unlike; otherwise like (each step is a single atomic write)
  let doc = await PhotoInteraction.findOneAndUpdate(
    { ...key, likes: uid },
    { $pull: { likes: uid } },
    { returnDocument: "after" }
  ).lean();
  if (!doc) {
    doc = await upsertInteraction(key, { $addToSet: { likes: uid }, $setOnInsert: { comments: [] } });
  }

  const payload = await publishInteraction(doc, uid);
  return ApiResponse.ok(res, { interaction: payload }, "Photo like updated.");
});

/** -------------------------------------------------------------------
 * POST /api/v1/companions/:id/photos/comment
 * Protected. Adds an Instagram-style comment on a companion photo.
 * ------------------------------------------------------------------ */
const addPhotoComment = asyncHandler(async (req, res) => {
  const companion = await findCompanionByIdOrCustom(req.params.id);
  if (!companion) throw ApiError.notFound("Companion not found.");
  if (await isBlockedBetween(req.user, companionKeys(companion))) {
    throw ApiError.forbidden("You can't interact with this profile.");
  }

  const photoUrl = String(req.body?.photoUrl || "").trim();
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const replyToInput = req.body?.replyTo;
  if (!text) throw ApiError.badRequest("Comment text cannot be empty.");
  if (text.length > 500) throw ApiError.badRequest("Comment cannot exceed 500 characters.");
  assertPhotoOnProfile(companion, photoUrl);

  const userName =
    req.user.firstName ||
    (req.user.name ? req.user.name.split(" ")[0] : "") ||
    "Velora Member";
  const userPhoto = req.user.photos?.[0] || "";

  const commentId = new mongoose.Types.ObjectId();
  const newComment = {
    _id: commentId,
    user: req.user._id,
    userName,
    userPhoto,
    text,
    likes: [],
    replyTo: replyToInput?.userName
      ? {
          commentId: isObjectId(replyToInput.commentId) ? replyToInput.commentId : null,
          userName: String(replyToInput.userName).slice(0, 80)
        }
      : undefined,
    createdAt: new Date()
  };

  const doc = await upsertInteraction(
    { companion: companion._id, photoUrl },
    { $push: { comments: newComment }, $setOnInsert: { likes: [] } }
  );

  const payload = await publishInteraction(doc, req.user._id);
  const savedComment =
    payload.comments.find((c) => String(c._id) === String(commentId)) ||
    payload.comments[payload.comments.length - 1];

  return ApiResponse.created(res, { interaction: payload, comment: savedComment }, "Comment added.");
});

/** -------------------------------------------------------------------
 * POST /api/v1/companions/:id/photos/comment/:commentId/like
 * Protected. Toggles like on a specific comment.
 * ------------------------------------------------------------------ */
const toggleCommentLike = asyncHandler(async (req, res) => {
  const companion = await findCompanionByIdOrCustom(req.params.id);
  if (!companion) throw ApiError.notFound("Companion not found.");
  if (await isBlockedBetween(req.user, companionKeys(companion))) {
    throw ApiError.forbidden("You can't interact with this profile.");
  }

  const { commentId } = req.params;
  if (!isObjectId(commentId)) throw ApiError.notFound("Comment not found.");
  const photoUrl = String(req.body?.photoUrl || "").trim();
  if (!photoUrl) throw ApiError.badRequest("photoUrl is required.");

  const key = { companion: companion._id, photoUrl };
  const uid = req.user._id;

  let doc = await PhotoInteraction.findOneAndUpdate(
    { ...key, comments: { $elemMatch: { _id: commentId, likes: uid } } },
    { $pull: { "comments.$.likes": uid } },
    { returnDocument: "after" }
  ).lean();
  if (!doc) {
    doc = await PhotoInteraction.findOneAndUpdate(
      { ...key, "comments._id": commentId },
      { $addToSet: { "comments.$.likes": uid } },
      { returnDocument: "after" }
    ).lean();
  }
  if (!doc) throw ApiError.notFound("Comment not found.");

  const payload = await publishInteraction(doc, uid);
  return ApiResponse.ok(res, { interaction: payload }, "Comment like updated.");
});

/** -------------------------------------------------------------------
 * DELETE /api/v1/companions/:id/photos/comment/:commentId
 * Protected. Deletes a comment (allowed for comment author or profile owner).
 * ------------------------------------------------------------------ */
const deletePhotoComment = asyncHandler(async (req, res) => {
  const companion = await findCompanionByIdOrCustom(req.params.id);
  if (!companion) throw ApiError.notFound("Companion not found.");

  const { commentId } = req.params;
  if (!isObjectId(commentId)) throw ApiError.notFound("Comment not found.");
  const photoUrl = String(req.body?.photoUrl || req.query?.photoUrl || "").trim();
  if (!photoUrl) throw ApiError.badRequest("photoUrl is required.");

  const key = { companion: companion._id, photoUrl };
  const existing = await PhotoInteraction.findOne(
    { ...key, "comments._id": commentId },
    { "comments.$": 1 }
  ).lean();
  const comment = existing?.comments?.[0];
  if (!comment) throw ApiError.notFound("Comment not found.");

  const isCommentAuthor = String(comment.user) === String(req.user._id);
  const isProfileOwner = companion.user && String(companion.user) === String(req.user._id);
  if (!isCommentAuthor && !isProfileOwner && req.user.role !== ROLES.ADMIN) {
    throw ApiError.forbidden("You can only delete your own comments or comments on your posts.");
  }

  const doc = await PhotoInteraction.findOneAndUpdate(
    key,
    { $pull: { comments: { _id: commentId } } },
    { returnDocument: "after" }
  ).lean();
  if (!doc) throw ApiError.notFound("Photo interactions not found.");

  const payload = await publishInteraction(doc, req.user._id);
  return ApiResponse.ok(res, { interaction: payload }, "Comment deleted.");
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
  getCompanionMoments,
  getPhotoInteractions,
  togglePhotoLike,
  addPhotoComment,
  toggleCommentLike,
  deletePhotoComment
};
