const Story = require("../models/Story");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { ROLES } = require("../config/constants");
const { ensureCloudinaryUrl, isCloudinaryUrl, isDataUri } = require("../services/cloudinaryService");
const { emitEvent } = require("../socket");
const { hiddenIdsFor, isBlockedBetween } = require("../utils/social");
const { areConnected, connectedIdsOf } = require("../utils/connections");
<<<<<<< HEAD
=======

const MAX_SELECTED_VIEWERS = 300;

/** Owner always; otherwise not blocked either way, and in the audience. */
const canSeeStory = async (story, user) => {
  const ownerId = String(story.user?._id || story.user);
  if (user?._id && String(user._id) === ownerId) return true;
  if (story.audience === "selected") {
    if (!user?._id) return false;
    if (!(story.allowedViewers || []).some((id) => String(id) === String(user._id))) return false;
  }
  if (story.audience === "connects" && !(await areConnected(ownerId, user?._id))) return false;
  const ownerKeys = [ownerId, story.companion?._id || story.companion].filter(Boolean).map(String);
  return !(await isBlockedBetween(user, ownerKeys));
};
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07

const MAX_SELECTED_VIEWERS = 300;
const DEFAULT_GRADIENT = "linear-gradient(135deg, #e11d48 0%, #9333ea 100%)";

/** Only plain gradients/colours: no url(), no long strings. */
const safeGradient = (v) =>
  typeof v === "string" &&
  v.length <= 200 &&
  /^(linear|radial)-gradient\([#a-z0-9%.,\s()-]+\)$/i.test(v.trim()) &&
  !/url\s*\(/i.test(v)
    ? v.trim()
    : DEFAULT_GRADIENT;
const safeColor = (v) =>
  typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim() : "#ffffff";

/** Owner always; otherwise not blocked either way, and in the audience. */
const canSeeStory = async (story, user) => {
  const ownerId = String(story.user?._id || story.user);
  if (user?._id && String(user._id) === ownerId) return true;
  if (story.audience === "selected") {
    if (!user?._id) return false;
    if (!(story.allowedViewers || []).some((id) => String(id) === String(user._id))) return false;
  }
  if (story.audience === "connects" && !(await areConnected(ownerId, user?._id))) return false;
  const ownerKeys = [ownerId, story.companion?._id || story.companion].filter(Boolean).map(String);
  return !(await isBlockedBetween(user, ownerKeys));
};

// No stock picture: an empty avatar lets the app show the person's initials
const DEFAULT_AVATAR = "";

const getDisplayName = (user, companion) => {
  // Companion profiles store firstName/lastName (there is no "name" field)
  const companionName = `${companion?.firstName || ""} ${companion?.lastName || ""}`.trim();
  if (companionName) return companionName;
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

const MAX_REPLY_LENGTH = 300;
const MAX_REPLIES_PER_USER_PER_STORY = 10;

const formatReplies = (replies) =>
  [...replies]
    .sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt))
    .map((r) => ({
      _id: r._id,
      user: r.user,
      userName: r.userName || "Member",
      userPhoto: r.userPhoto || "",
      text: r.text,
      sentAt: r.sentAt
    }));

const formatStory = (story, currentUserId, companionDoc = null) => {
  const userObj = story.user && typeof story.user === "object" ? story.user : null;
  const ownerId = String(userObj?._id || story.user);
  const isOwner = Boolean(currentUserId && String(currentUserId) === ownerId);

  const likesArr = Array.isArray(story.likes) ? story.likes : [];
  const repliesArr = Array.isArray(story.replies) ? story.replies : [];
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
    // Who liked (owner only). Names come from the viewer list, since a like
    // only stores the user id; anyone who liked has opened the story.
    likers: isOwner
      ? likesArr.map((id) => {
          const v = viewersArr.find((x) => String(x.user) === String(id));
          return {
            user: id,
            userName: v?.userName || "Someone",
            userPhoto: v?.userPhoto || "",
            at: v?.viewedAt || story.updatedAt || story.createdAt
          };
        })
      : [],
    // Story messages are private to the owner (read-only for them).
    replies: isOwner ? formatReplies(repliesArr) : [],
    audience: story.audience || "everyone",
    selectedCount: isOwner ? (story.allowedViewers || []).length : undefined,
    repliesCount: isOwner ? repliesArr.length : 0,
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
    .populate("companion", "firstName lastName photos city")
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
      .select("user firstName lastName photos city")
      .lean();
    companions.forEach((c) => {
      companionMap.set(String(c.user), c);
    });
  }

  const groupMap = new Map();
  const [hidden, myConnects] = await Promise.all([
    hiddenIdsFor(req.user),
    currentUserId ? connectedIdsOf(currentUserId) : new Set()
  ]);

  for (const story of activeStories) {
    const userObj = story.user && typeof story.user === "object" ? story.user : null;
    const ownerId = String(userObj?._id || story.user);
    const isMine = Boolean(currentUserId && ownerId === currentUserId);

    // blocked either way → never shown
    const companionId = String(story.companion?._id || story.companion || "");
    if (!isMine && (hidden.has(ownerId) || (companionId && hidden.has(companionId)))) continue;

    // "Selected people" stories reach only the people the owner picked
    if (
      !isMine &&
      story.audience === "selected" &&
      !(currentUserId && (story.allowedViewers || []).some((id) => String(id) === currentUserId))
    ) {
      continue;
    }
    // "Connects" stories reach only people connected with the owner
    if (!isMine && story.audience === "connects" && !myConnects.has(ownerId)) continue;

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
    if (formatted.audience === "selected") group.hasSelected = true;
    if (formatted.audience === "connects") group.hasConnects = true;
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
  const { type, mediaUrl, text, bgGradient, textColor, audience, allowedViewers } = req.body;

  const storyAudience = ["selected", "connects"].includes(audience) ? audience : "everyone";
  const me = String(req.user._id);
  const selectedIds =
    storyAudience === "selected"
      ? [...new Set((Array.isArray(allowedViewers) ? allowedViewers : []).map(String))]
          .filter((id) => id !== me && /^[a-f\d]{24}$/i.test(id))
          .slice(0, MAX_SELECTED_VIEWERS)
      : [];
  if (storyAudience === "selected" && selectedIds.length === 0) {
    throw ApiError.badRequest("Pick at least one person who can see this story.");
  }
  const cleanText = typeof text === "string" ? text.trim() : "";
  const rawMedia = typeof mediaUrl === "string" ? mediaUrl.trim() : "";

  if (!rawMedia && !cleanText) {
    throw ApiError.badRequest("Please add a photo or write some text for your story.");
  }

  if (cleanText.length > 500) {
    throw ApiError.badRequest("Story text cannot exceed 500 characters.");
  }

  // Stories take media uploaded from the device only, not links to other sites
  if (rawMedia && !isCloudinaryUrl(rawMedia) && !isDataUri(rawMedia)) {
    throw ApiError.badRequest("Please upload a photo or video from your device.");
  }

  const storyType = rawMedia ? (type === "video" ? "video" : "image") : "text";

  let finalMediaUrl = "";
  if (rawMedia) {
    try {
      finalMediaUrl = await ensureCloudinaryUrl(rawMedia, "stories");
    } catch {
      finalMediaUrl = rawMedia;
    }
  }

  const companion = await Companion.findOne({ user: req.user._id })
    .select("_id firstName lastName photos city")
    .lean();

  const story = await Story.create({
    user: req.user._id,
    companion: companion?._id || null,
    type: storyType,
    mediaUrl: finalMediaUrl,
    text: cleanText,
<<<<<<< HEAD
    bgGradient: safeGradient(bgGradient),
    textColor: safeColor(textColor),
=======
    bgGradient: bgGradient || "linear-gradient(135deg, #e11d48 0%, #9333ea 100%)",
    textColor: textColor || "#ffffff",
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
    audience: storyAudience,
    allowedViewers: selectedIds,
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
  if (!(await canSeeStory(story, req.user))) {
    throw ApiError.notFound("Story not found or expired.");
  }

  const viewerId = String(req.user._id);
  const ownerId = String(story.user);
  let viewsCount = story.viewers.length;

  if (viewerId !== ownerId && !story.viewers.some((v) => String(v.user) === viewerId)) {
    const companion = await Companion.findOne({ user: req.user._id })
      .select("firstName lastName photos")
      .lean();
    // one atomic write; a second tab opening the same story can't add a duplicate
    const updated = await Story.findOneAndUpdate(
      { _id: story._id, "viewers.user": { $ne: req.user._id } },
      {
        $push: {
          viewers: {
            user: req.user._id,
            userName: getDisplayName(req.user, companion),
            userPhoto: getAvatarUrl(req.user, companion),
            viewedAt: new Date()
          }
        }
      },
      { returnDocument: "after", projection: { viewers: 1 } }
    ).lean();
    if (updated) {
      viewsCount = updated.viewers.length;
      emitEvent("story:updated", { storyId: String(story._id), userId: ownerId, viewsCount });
    }
  }

  res.status(200).json(
    new ApiResponse(
      200,
      {
        storyId: String(story._id),
        viewsCount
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
  if (!(await canSeeStory(story, req.user))) {
    throw ApiError.notFound("Story not found or expired.");
<<<<<<< HEAD
=======
  }

  const userId = String(req.user._id);
  const idx = story.likes.findIndex((id) => String(id) === userId);
  let likedByMe = false;

  if (idx >= 0) {
    story.likes.splice(idx, 1);
  } else {
    story.likes.push(req.user._id);
    likedByMe = true;
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
  }

  const uid = req.user._id;
  let likedByMe = false;
  let updated = await Story.findOneAndUpdate(
    { _id: story._id, likes: uid },
    { $pull: { likes: uid } },
    { returnDocument: "after", projection: { likes: 1, user: 1 } }
  ).lean();
  if (!updated) {
    updated = await Story.findOneAndUpdate(
      { _id: story._id },
      { $addToSet: { likes: uid } },
      { returnDocument: "after", projection: { likes: 1, user: 1 } }
    ).lean();
    likedByMe = true;
  }
  if (!updated) throw ApiError.notFound("Story not found or expired.");
  const likesCount = updated.likes.length;

  emitEvent("story:updated", {
    storyId: String(story._id),
    userId: String(story.user),
    likesCount
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        storyId: String(story._id),
        likedByMe,
        likesCount
      },
      likedByMe ? "Story liked" : "Story unliked"
    )
  );
});

/**
 * POST /api/v1/stories/:storyId/reply
 * Send a one-way text message on someone else's story.
 * Only the story owner can read it, and they cannot reply to it from the story.
 */
exports.replyToStory = asyncHandler(async (req, res) => {
  const { storyId } = req.params;
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";

  if (!text) {
    throw ApiError.badRequest("Please write a message.");
  }
  if (text.length > MAX_REPLY_LENGTH) {
    throw ApiError.badRequest(`Message cannot exceed ${MAX_REPLY_LENGTH} characters.`);
  }

  const story = await Story.findById(storyId);
  if (!story || story.expiresAt <= new Date()) {
    throw ApiError.notFound("Story not found or expired.");
  }
  if (!(await canSeeStory(story, req.user))) {
    throw ApiError.notFound("Story not found or expired.");
  }

  const senderId = String(req.user._id);
  const ownerId = String(story.user);

  if (senderId === ownerId) {
    throw ApiError.badRequest("You can't send a message on your own story.");
  }

  const sentByMe = story.replies.filter((r) => String(r.user) === senderId).length;
  if (sentByMe >= MAX_REPLIES_PER_USER_PER_STORY) {
    throw ApiError.badRequest("You've sent the maximum number of messages on this story.");
  }

  const companion = await Companion.findOne({ user: req.user._id })
<<<<<<< HEAD
    .select("firstName lastName photos")
    .lean();

  const updated = await Story.findOneAndUpdate(
    { _id: story._id },
    {
      $push: {
        replies: {
          user: req.user._id,
          userName: getDisplayName(req.user, companion),
          userPhoto: getAvatarUrl(req.user, companion),
          text,
          sentAt: new Date()
        }
      }
    },
    { returnDocument: "after", projection: { replies: 1 } }
  ).lean();
  if (!updated) throw ApiError.notFound("Story not found or expired.");
=======
    .select("name photos")
    .lean();

  story.replies.push({
    user: req.user._id,
    userName: getDisplayName(req.user, companion),
    userPhoto: getAvatarUrl(req.user, companion),
    text,
    sentAt: new Date()
  });
  await story.save();
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07

  emitEvent("story:updated", {
    storyId: String(story._id),
    userId: ownerId,
<<<<<<< HEAD
    repliesCount: updated.replies.length
=======
    repliesCount: story.replies.length
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
  });

  res.status(201).json(
    new ApiResponse(201, { storyId: String(story._id) }, "Message sent")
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
