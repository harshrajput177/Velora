const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { ensureCloudinaryUrl } = require("../services/cloudinaryService");
const { emitEvent } = require("../socket");
const { resolveCompanionById } = require("../utils/resolveCompanion");
const { isBlockedBetween, companionKeys, resolveTarget } = require("../utils/social");
const { areConnected } = require("../utils/connections");
const { isPremiumUser } = require("../utils/premium");
const User = require("../models/User");

/** Everyone on the other side of a conversation (user ids + companion profile id). */
const otherSideIds = (conversation, meId) => [
  ...conversation.participants.map(String).filter((id) => id !== String(meId)),
  ...(conversation.companion ? [String(conversation.companion._id || conversation.companion)] : [])
];

/** Messages that haven't expired yet (the TTL monitor only sweeps once a minute). */
const liveFilter = () => ({
  $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }]
});

/** Adds `saved` / `savedByMe` flags without leaking the raw id list shape. */
const decorate = (msg, userId) => {
  const savedBy = (msg.savedBy || []).map(String);
  return {
    ...msg,
    savedBy,
    saved: savedBy.length > 0,
    savedByMe: savedBy.includes(String(userId))
  };
};

/** One-to-one chat between two members (no companion profile involved). */
const openDirectConversation = async (req, res, otherUserId) => {
  const me = String(req.user._id);
  if (otherUserId === me) throw ApiError.badRequest("You cannot start a conversation with yourself.");
  if (await isBlockedBetween(req.user, [otherUserId])) {
    throw ApiError.forbidden("You can't message this person.");
  }
  if (!(await areConnected(me, otherUserId))) {
    throw ApiError.forbidden("Connect with this person first to message them.");
  }

  let conversation = await Conversation.findOne({
    participants: { $all: [req.user._id, otherUserId], $size: 2 },
    companion: { $in: [null] }
  });
  if (!conversation) {
    conversation = await Conversation.create({ participants: [req.user._id, otherUserId] });
  }

<<<<<<< HEAD
  await conversation.populate("participants", "firstName lastName username photos role");
=======
  await conversation.populate("participants", "firstName lastName username photos email role");
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
  return ApiResponse.ok(res, { conversation }, "Conversation ready.");
};

/** -------------------------------------------------------------------
 * POST /api/v1/messages/conversations
 * Protected. Open or find existing conversation with a companion.
 * ------------------------------------------------------------------ */
const openConversation = asyncHandler(async (req, res) => {
  const { companionId, userId } = req.body;
  if (!companionId && !userId) throw ApiError.badRequest("companionId or userId is required.");

  let companion = companionId ? await resolveCompanionById(companionId) : null;

  // A person without a companion profile: direct chat, only between connects
  if (!companion && userId) {
    const target = await resolveTarget(userId);
    if (!target?.userId) throw ApiError.notFound("Person not found.");
    if (target.companionId) {
      companion = await resolveCompanionById(target.companionId);
    } else {
      return openDirectConversation(req, res, target.userId);
    }
  }

  if (!companion) throw ApiError.notFound("Companion not found.");

  if (await isBlockedBetween(req.user, companionKeys(companion))) {
    throw ApiError.forbidden("You can't message this person.");
  }

  // If companion is linked to a User, that user is the second participant
  const companionUserId = companion.user;
  if (companionUserId && companionUserId.toString() === req.user._id.toString()) {
    throw ApiError.badRequest("You cannot start a conversation with yourself.");
  }

  let conversation;
  if (companionUserId) {
    conversation = await Conversation.findOne({
      participants: { $all: [req.user._id, companionUserId] }
    });
  } else {
    conversation = await Conversation.findOne({
      participants: req.user._id,
      companion: companion._id
    });
  }

  if (!conversation) {
    conversation = await Conversation.create({
      participants: companionUserId
        ? [req.user._id, companionUserId]
        : [req.user._id],
      companion: companion._id
    });
  }

  await conversation.populate("companion", "firstName lastName photos area availableNow rating user");
<<<<<<< HEAD
  await conversation.populate("participants", "firstName lastName username photos role");
=======
  await conversation.populate("participants", "firstName lastName username photos email role");
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07

  return ApiResponse.ok(res, { conversation }, "Conversation ready.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/messages/conversations
 * Protected. All conversations for the current user.
 * ------------------------------------------------------------------ */
const getConversations = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({
    participants: req.user._id
  })
    .sort({ updatedAt: -1 })
    .populate("companion", "firstName lastName photos area availableNow rating user")
<<<<<<< HEAD
    .populate("participants", "firstName lastName username photos role")
=======
    .populate("participants", "firstName lastName username photos email role")
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
    .lean();

  // The stored lastMessage snapshot can outlive a disappearing message, so the
  // preview is rebuilt from messages that still exist.
  if (conversations.length > 0) {
    const latest = await Message.aggregate([
      {
        $match: {
          conversation: { $in: conversations.map((c) => c._id) },
          ...liveFilter()
        }
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$conversation",
          text: { $first: "$text" },
          sender: { $first: "$sender" },
          createdAt: { $first: "$createdAt" }
        }
      }
    ]);
    const byConvo = new Map(latest.map((m) => [String(m._id), m]));
    conversations.forEach((c) => {
      const live = byConvo.get(String(c._id));
      c.lastMessage = live
        ? { text: live.text, sender: live.sender, createdAt: live.createdAt }
        : { text: "", sender: null, createdAt: c.lastMessage?.createdAt || c.updatedAt };
    });
  }

  return ApiResponse.ok(res, { conversations }, "Conversations fetched.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/messages/conversations/:conversationId/messages
 * Protected. Paginated messages inside a conversation.
 * ------------------------------------------------------------------ */
const getMessages = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const { page = 1, limit = 40 } = req.query;

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound("Conversation not found.");

  const isMember = conversation.participants
    .map((p) => p.toString())
    .includes(req.user._id.toString());

  if (!isMember) throw ApiError.forbidden("You are not a participant of this conversation.");

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 40));

  const now = new Date();
  const unseenFromOthers = {
    conversation: conversationId,
    sender: { $ne: req.user._id },
    isRead: false
  };

  // Opening the chat counts as "seen": the 24-hour clock starts now
  // (saved messages are only marked as seen, never given an expiry).
  const [newlySeen] = await Promise.all([
    Message.updateMany(
      { ...unseenFromOthers, "savedBy.0": { $exists: false } },
      { isRead: true, seenAt: now, expiresAt: new Date(now.getTime() + Message.SEEN_TTL_MS) }
    ),
    Message.updateMany(
      { ...unseenFromOthers, "savedBy.0": { $exists: true } },
      { isRead: true, seenAt: now }
    )
  ]);

  if (newlySeen.modifiedCount > 0) {
    emitEvent("chat:seen", { conversationId, seenAt: now }, `convo:${conversationId}`);
  }

  const messages = await Message.find({ conversation: conversationId, ...liveFilter() })
    .sort({ createdAt: -1 })
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum)
    .populate("sender", "firstName role")
    .lean();

  return ApiResponse.ok(
    res,
    { messages: messages.reverse().map((m) => decorate(m, req.user._id)) },
    "Messages fetched.",
    { page: pageNum }
  );
});

/** -------------------------------------------------------------------
 * POST /api/v1/messages/conversations/:conversationId/messages
 * Protected. Send a message.
 * ------------------------------------------------------------------ */
const sendMessage = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const { mediaUrl = "", mediaType = "text", isEphemeral = false, ephemeralDuration = 0, attachments = [] } = req.body;
  const text = typeof req.body.text === "string" ? req.body.text : "";

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound("Conversation not found.");

  const isMember = conversation.participants
    .map((p) => p.toString())
    .includes(req.user._id.toString());
  if (!isMember) throw ApiError.forbidden("You cannot send messages in this conversation.");
  if (await isBlockedBetween(req.user, otherSideIds(conversation, req.user._id))) {
    throw ApiError.forbidden("You can't message this person.");
  }

  const folder = isEphemeral || mediaType === "moment" ? "moments" : "messages";
  const resolvedMediaUrl = mediaUrl ? await ensureCloudinaryUrl(mediaUrl, folder) : "";
  const resolvedAttachments = Array.isArray(attachments) && attachments.length > 0
    ? await Promise.all(attachments.map((item) => ensureCloudinaryUrl(item, folder)))
    : [];

  const cleanText = text.trim() || (resolvedMediaUrl ? (isEphemeral ? "⚡ Sent a Quick Snap" : "📷 Shared a photo") : "");

  const message = await Message.create({
    conversation: conversationId,
    sender: req.user._id,
    text: cleanText,
    mediaUrl: resolvedMediaUrl,
    mediaType: resolvedMediaUrl && mediaType === "text" ? "image" : mediaType,
    isEphemeral: Boolean(isEphemeral),
    ephemeralDuration: Number(ephemeralDuration) || 0,
    attachments: resolvedAttachments
  });

  // Update conversation's lastMessage snapshot
  conversation.lastMessage = {
    text: message.text,
    sender: req.user._id,
    createdAt: message.createdAt
  };
  await conversation.save();

  await message.populate("sender", "role firstName lastName photos");

  const payload = message.toObject();
  emitEvent("chat:receive", payload, `convo:${conversationId}`);
  for (const participantId of conversation.participants) {
    emitEvent("chat:receive", payload, `user:${participantId.toString()}`);
  }

  return ApiResponse.created(res, { message: payload }, "Message sent.");
});

/** -------------------------------------------------------------------
 * PATCH /api/v1/messages/conversations/:conversationId/messages/:messageId/save
 * Protected. Save a message in the chat (keeps it) or unsave it (it disappears
 * 24 hours after it was seen, or right away if that time has already passed).
 * Either participant can save, like Snapchat.
 * ------------------------------------------------------------------ */
const toggleSaveMessage = asyncHandler(async (req, res) => {
  const { conversationId, messageId } = req.params;

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound("Conversation not found.");

  const isMember = conversation.participants
    .map((p) => p.toString())
    .includes(req.user._id.toString());
  if (!isMember) throw ApiError.forbidden("You are not a participant of this conversation.");

  const message = await Message.findOne({ _id: messageId, conversation: conversationId, ...liveFilter() });
  if (!message) throw ApiError.notFound("This message has already disappeared.");

  const me = String(req.user._id);
  const alreadySaved = message.savedBy.some((id) => String(id) === me);

  if (alreadySaved) {
    message.savedBy = message.savedBy.filter((id) => String(id) !== me);
  } else {
    message.savedBy.push(req.user._id);
  }

  if (message.savedBy.length > 0) {
    message.expiresAt = null;
  } else if (message.seenAt) {
    const due = message.seenAt.getTime() + Message.SEEN_TTL_MS;
    message.expiresAt = new Date(Math.max(due, Date.now()));
  } else {
    message.expiresAt = new Date(message.createdAt.getTime() + Message.UNSEEN_TTL_MS);
  }

  await message.save();

  const payload = decorate(
    {
      _id: message._id,
      conversation: message.conversation,
      savedBy: message.savedBy,
      expiresAt: message.expiresAt
    },
    req.user._id
  );
  emitEvent("chat:updated", payload, `convo:${conversationId}`);

  return ApiResponse.ok(
    res,
    { message: payload },
    alreadySaved ? "Message unsaved." : "Message saved in chat."
  );
});


/** -------------------------------------------------------------------
 * GET /api/v1/messages/conversations/:conversationId/access
 * Protected. Who can reply here. Anyone in the chat can read; only Pro
 * members can send. `partnerCanReply` lets a Pro sender know the other
 * person can read but not answer yet.
 * ------------------------------------------------------------------ */
const getChatAccess = asyncHandler(async (req, res) => {
  const conversation = await Conversation.findById(req.params.conversationId).lean();
  if (!conversation) throw ApiError.notFound("Conversation not found.");
  const me = String(req.user._id);
  const participantIds = conversation.participants.map(String);
  if (!participantIds.includes(me)) throw ApiError.forbidden("You are not a participant of this conversation.");

  const partnerId = participantIds.find((id) => id !== me) || null;
  let partner = null;
  if (partnerId) {
    partner = await User.findById(partnerId).select("_id role").lean();
  } else if (conversation.companion) {
    const c = await Companion.findById(conversation.companion).select("user").lean();
    if (c?.user) partner = await User.findById(c.user).select("_id role").lean();
  }

  const [canReply, partnerCanReply] = await Promise.all([
    isPremiumUser(req.user),
    partner ? isPremiumUser(partner) : Promise.resolve(null)
  ]);

  return ApiResponse.ok(res, { canReply, partnerCanReply }, "Chat access.");
});

module.exports = { openConversation, getConversations, getMessages, sendMessage, toggleSaveMessage, getChatAccess };
