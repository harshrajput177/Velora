const Story = require("../models/Story");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { ROLES } = require("../config/constants");
const { ensureCloudinaryUrl } = require("../services/cloudinaryService");
const { emitEvent } = require("../socket");

const DEFAULT_AVATAR =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80";

const getDisplayName = (user, companion) => {
  if (companion?.name) return companion.name;
  if (user?.firstName) {
    return `${user.firstName}${user.lastName ? ` ${user.lastName}` : ""}`.trim();
  }
  return "Member";
};

const getAvatarUrl = (user, companion) => {
  return (
    companion?.photos?.[0] ||
    user?.photos?.[0] ||
    DEFAULT_AVATAR
  );
};

const formatStory = (story, currentUserId, companionDoc = null) => {
  const userObj = story.user && typeof story.user === "object" ? story.user : null;
  const ownerId = String(userObj?._id || story.user);
  const isOwner = Boolean(currentUserId && String(currentUserId) === ownerId);

  const likesArr = Array.isArray(story.likes) ? story.likes : [];
  const viewersArr = Array.isArray(story.viewers) ? story.viewers : [];

  const likedByMe = Boolean(
    currentUserId && likesArr.some((id) => String(id) === String(currentUserId))
  );
  const viewedByMe = Boolean(
    currentUserId &&
      (isOwner || viewersArr.some((v) => String(v.user) === String(currentUserId)))
  );

  return {
    _id: story._id,
    userId: ownerId,
    companionId: companionDoc?._id || story.companion?._id || story.companion || null,
    type: story.type,
    mediaUrl: story.mediaUrl || "",
    text: story.text || "",
    bgGradient: story.bgGradient || "linear-gradient(135deg, #e11d48 0%, #9333ea 100%)",
    textColor: story.textColor || "#ffffff",
    likesCount: likesArr.length,
    likedByMe,
    viewsCount: viewersArr.length,
    viewedByMe,
    viewers: isOwner ? viewersArr : [],
    isOwner,
    createdAt: story.createdAt,
    expiresAt: story.expiresAt
  };
};

/**
 * GET /api/v1/stories
 * Returns active (non-expired) stories grouped by user for the Instagram Story tray.
 */
exports.getStories = asyncHandler(async (req, res) => {
  const now = new Date();
  const currentUserId = req.user?._id ? String(req.user._id) : null;

  const activeStories = await Story.find({ expiresAt: { $gt: now } })
    .populate("user", "firstName lastName photos role")
    .populate("companion", "name photos city verified")
    .sort({ createdAt: 1 })
    .lean();

  // Backfill companion profile for users who may have one even if story.companion is null
  const missingCompanionUserIds = [
    ...new Set(
      activeStories
        .filter((s) => !s.companion && s.user?._id)
        .map((s) => String(s.user._id))
    )
  ];

  const companionMap = new Map();
  if (missingCompanionUserIds.length > 0) {
    const companions = await Companion.find({
      user: { $in: missingCompanionUserIds }
    })
      .select("user name photos city verified")
      .lean();
    companions.forEach((c) => {
      companionMap.set(String(c.user), c);
    });
  }

  const groupMap = new Map();

  for (const story of activeStories) {
    const userObj = story.user && typeof story.user === "object" ? story.user : null;
    const ownerId = String(userObj?._id || story.user);
    const companionDoc =
      (story.companion && typeof story.companion === "object" ? story.companion : null) ||
      companionMap.get(ownerId) ||
      null;

    const formatted = formatStory(story, currentUserId, companionDoc);

    if (!groupMap.has(ownerId)) {
      groupMap.set(ownerId, {
        userId: ownerId,
        companionId: companionDoc?._id ? String(companionDoc._id) : null,
        name: getDisplayName(userObj, companionDoc),
        avatar: getAvatarUrl(userObj, companionDoc),
        city: companionDoc?.city || "",
        verified: Boolean(companionDoc?.verified),
        isMe: Boolean(currentUserId && ownerId === currentUserId),
        hasUnseen: false,
        latestAt: story.createdAt,
        stories: []
      });
    }

    const group = groupMap.get(ownerId);
    group.stories.push(formatted);
    if (!formatted.viewedByMe) {
      group.hasUnseen = true;
    }
    if (new Date(story.createdAt) > new Date(group.latestAt)) {
      group.latestAt = story.createdAt;
    }
  }

  // Sort: current user first, then unseen groups, then most recently posted
  const groups = Array.from(groupMap.values()).sort((a, b) => {
    if (a.isMe && !b.isMe) return -1;
    if (!a.isMe && b.isMe) return 1;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return new Date(b.latestAt) - new Date(a.latestAt);
  });

  res.status(200).json(new ApiResponse(200, { groups }, "Active stories retrieved"));
});

/**
 * POST /api/v1/stories
 * Create a new 24-hour story (image+text or text-only).
 */
exports.createStory = asyncHandler(async (req, res) => {
  const { type, mediaUrl, text, bgGradient, textColor } = req.body;
  const cleanText = typeof text === "string" ? text.trim() : "";
  const rawMedia = typeof mediaUrl === "string" ? mediaUrl.trim() : "";

  if (!rawMedia && !cleanText) {
    throw ApiError.badRequest("Please add a photo or write some text for your story.");
  }

  if (cleanText.length > 500) {
    throw ApiError.badRequest("Story text cannot exceed 500 characters.");
  }

  const storyType = rawMedia ? "image" : type === "text" ? "text" : "text";

  let finalMediaUrl = "";
  if (rawMedia) {
    try {
      finalMediaUrl = await ensureCloudinaryUrl(rawMedia, "stories");
    } catch {
      finalMediaUrl = rawMedia;
    }
  }

  const companion = await Companion.findOne({ user: req.user._id })
    .select("_id name photos city verified")
    .lean();

  const story = await Story.create({
    user: req.user._id,
    companion: companion?._id || null,
    type: storyType,
    mediaUrl: finalMediaUrl,
    text: cleanText,
    bgGradient: bgGradient || "linear-gradient(135deg, #e11d48 0%, #9333ea 100%)",
    textColor: textColor || "#ffffff",
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
  });

  emitEvent("story:created", {
    storyId: String(story._id),
    userId: String(req.user._id)
  });

  res.status(201).json(
    new ApiResponse(
      201,
      { story: formatStory(story.toObject(), req.user._id, companion) },
      "Story posted for 24 hours!"
    )
  );
});

/**
 * POST /api/v1/stories/:storyId/view
 * Mark a story as viewed by the current user.
 */
exports.viewStory = asyncHandler(async (req, res) => {
  const { storyId } = req.params;
  const story = await Story.findById(storyId);

  if (!story || story.expiresAt <= new Date()) {
    throw ApiError.notFound("Story not found or expired.");
  }

  const viewerId = String(req.user._id);
  const ownerId = String(story.user);

  if (viewerId !== ownerId) {
    const alreadyViewed = story.viewers.some((v) => String(v.user) === viewerId);
    if (!alreadyViewed) {
      const companion = await Companion.findOne({ user: req.user._id })
        .select("name photos")
        .lean();
      story.viewers.push({
        user: req.user._id,
        userName: getDisplayName(req.user, companion),
        userPhoto: getAvatarUrl(req.user, companion),
        viewedAt: new Date()
      });
      await story.save();

      emitEvent("story:updated", {
        storyId: String(story._id),
        userId: ownerId,
        viewsCount: story.viewers.length
      });
    }
  }

  res.status(200).json(
    new ApiResponse(
      200,
      {
        storyId: String(story._id),
        viewsCount: story.viewers.length
      },
      "Story view recorded"
    )
  );
});

/**
 * POST /api/v1/stories/:storyId/like
 * Toggle heart/like on a story.
 */
exports.toggleStoryLike = asyncHandler(async (req, res) => {
  const { storyId } = req.params;
  const story = await Story.findById(storyId);

  if (!story || story.expiresAt <= new Date()) {
    throw ApiError.notFound("Story not found or expired.");
  }

  const userId = String(req.user._id);
  const idx = story.likes.findIndex((id) => String(id) === userId);
  let likedByMe = false;

  if (idx >= 0) {
    story.likes.splice(idx, 1);
  } else {
    story.likes.push(req.user._id);
    likedByMe = true;
  }

  await story.save();

  emitEvent("story:updated", {
    storyId: String(story._id),
    userId: String(story.user),
    likesCount: story.likes.length
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        storyId: String(story._id),
        likedByMe,
        likesCount: story.likes.length
      },
      likedByMe ? "Story liked" : "Story unliked"
    )
  );
});

/**
 * DELETE /api/v1/stories/:storyId
 * Delete own story (or admin).
 */
exports.deleteStory = asyncHandler(async (req, res) => {
  const { storyId } = req.params;
  const story = await Story.findById(storyId);

  if (!story) {
    throw ApiError.notFound("Story not found.");
  }

  const isOwner = String(story.user) === String(req.user._id);
  const isAdmin = req.user.role === ROLES.ADMIN;

  if (!isOwner && !isAdmin) {
    throw ApiError.forbidden("You can only delete your own stories.");
  }

  await Story.deleteOne({ _id: story._id });

  emitEvent("story:deleted", {
    storyId: String(story._id),
    userId: String(story.user)
  });

  res.status(200).json(
    new ApiResponse(200, { storyId: String(story._id) }, "Story deleted")
  );
});
