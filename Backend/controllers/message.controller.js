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

/** Recomputes conversation.lastMessage from the latest surviving message and broadcasts deleted IDs. */
const syncAfterDeletion = async (conversation, deletedIds = []) => {
  if (!conversation || !deletedIds.length) return;
  const convoId = conversation._id;
  const latest = await Message.findOne({ conversation: convoId, ...liveFilter() })
    .sort({ createdAt: -1 })
    .select("text sender createdAt")
    .lean();

  conversation.lastMessage = latest
    ? { text: latest.text, sender: latest.sender, createdAt: latest.createdAt }
    : { text: "", sender: null, createdAt: conversation.updatedAt || new Date() };
  await conversation.save();

  const payload = {
    conversationId: String(convoId),
    messageIds: deletedIds.map(String),
    lastMessage: conversation.lastMessage
  };
  emitEvent("chat:deleted", payload, `convo:${convoId}`);
  for (const participantId of conversation.participants || []) {
    emitEvent("chat:deleted", payload, `user:${String(participantId)}`);
  }
};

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

  await conversation.populate("participants", "firstName lastName username photos role");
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
  await conversation.populate("participants", "firstName lastName username photos role");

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
    .populate("participants", "firstName lastName username photos role")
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

  // Remove any expired messages or already-viewed Quick Snaps from MongoDB
  const staleSnapsOrExpired = await Message.find({
    conversation: conversationId,
    $or: [
      { expiresAt: { $ne: null, $lte: now } },
      { snapViewed: true }
    ]
  })
    .select("_id")
    .lean();

  if (staleSnapsOrExpired.length > 0) {
    const staleIds = staleSnapsOrExpired.map((m) => m._id);
    await Message.deleteMany({ _id: { $in: staleIds } });
    await syncAfterDeletion(conversation, staleIds);
  }

  // If mode is "immediate", any previously-seen unsaved messages from earlier visits are purged now
  if (conversation.disappearMode === "immediate") {
    const oldSeen = await Message.find({
      conversation: conversationId,
      isRead: true,
      "savedBy.0": { $exists: false }
    })
      .select("_id")
      .lean();
    if (oldSeen.length > 0) {
      const oldIds = oldSeen.map((m) => m._id);
      await Message.deleteMany({ _id: { $in: oldIds } });
      await syncAfterDeletion(conversation, oldIds);
    }
  }

  const unseenFromOthers = {
    conversation: conversationId,
    sender: { $ne: req.user._id },
    isRead: false
  };

  // Opening the chat counts as "seen":
  // - In "permanent" mode: marked seen and expiresAt cleared (never auto-deleted)
  // - In "24h" mode: 24-hour TTL clock starts now
  // - In "immediate" mode: marked seen now (deleted from DB as soon as user leaves/consumes)
  const seenUpdate =
    conversation.disappearMode === "permanent"
      ? { isRead: true, seenAt: now, expiresAt: null }
      : conversation.disappearMode === "immediate"
      ? { isRead: true, seenAt: now }
      : { isRead: true, seenAt: now, expiresAt: new Date(now.getTime() + Message.SEEN_TTL_MS) };

  const [newlySeen] = await Promise.all([
    Message.updateMany(
      { ...unseenFromOthers, "savedBy.0": { $exists: false } },
      seenUpdate
    ),
    Message.updateMany(
      { ...unseenFromOthers, "savedBy.0": { $exists: true } },
      { isRead: true, seenAt: now }
    )
  ]);

  if (newlySeen.modifiedCount > 0) {
    emitEvent("chat:seen", { conversationId, seenAt: now }, `convo:${conversationId}`);
  }

  const messages = await Message.find({
    conversation: conversationId,
    snapViewed: { $ne: true },
    ...liveFilter()
  })
    .sort({ createdAt: -1 })
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum)
    .populate("sender", "firstName role")
    .lean();

  return ApiResponse.ok(
    res,
    {
      messages: messages.reverse().map((m) => decorate(m, req.user._id)),
      disappearMode: conversation.disappearMode || "24h"
    },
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
    attachments: resolvedAttachments,
    ...(conversation.disappearMode === "permanent" && !isEphemeral ? { expiresAt: null } : {})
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

/** -------------------------------------------------------------------
 * PATCH /api/v1/messages/conversations/:conversationId/disappear-mode
 * Protected. Switch between "permanent", "24h", and "immediate".
 * ------------------------------------------------------------------ */
const updateDisappearMode = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const { mode } = req.body;
  if (!["permanent", "24h", "immediate"].includes(mode)) {
    throw ApiError.badRequest("Disappear mode must be 'permanent', '24h', or 'immediate'.");
  }

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound("Conversation not found.");

  const isMember = conversation.participants.map(String).includes(String(req.user._id));
  if (!isMember) throw ApiError.forbidden("You are not a participant of this conversation.");

  conversation.disappearMode = mode;
  await conversation.save();

  const payload = { conversationId: String(conversation._id), disappearMode: mode };
  emitEvent("chat:mode", payload, `convo:${conversationId}`);
  for (const participantId of conversation.participants) {
    emitEvent("chat:mode", payload, `user:${String(participantId)}`);
  }

  if (mode === "permanent") {
    await Message.updateMany(
      { conversation: conversationId, isEphemeral: { $ne: true }, ...liveFilter() },
      { $set: { expiresAt: null } }
    );
  } else if (mode === "24h") {
    const expiry = new Date(Date.now() + Message.SEEN_TTL_MS);
    await Message.updateMany(
      { conversation: conversationId, isRead: true, "savedBy.0": { $exists: false } },
      { $set: { expiresAt: expiry } }
    );
  } else if (mode === "immediate") {
    const seenUnsaved = await Message.find({
      conversation: conversationId,
      isRead: true,
      "savedBy.0": { $exists: false }
    })
      .select("_id")
      .lean();
    if (seenUnsaved.length > 0) {
      const ids = seenUnsaved.map((m) => m._id);
      await Message.deleteMany({ _id: { $in: ids } });
      await syncAfterDeletion(conversation, ids);
    }
  }

  const label =
    mode === "permanent"
      ? "Permanent (kept forever)"
      : mode === "immediate"
      ? "Immediately after viewing"
      : "24 hours after viewing";
  return ApiResponse.ok(res, payload, `Chat retention set to ${label}.`);
});

/** -------------------------------------------------------------------
 * POST /api/v1/messages/conversations/:conversationId/consume
 * Protected. Immediately deletes seen, unsaved messages from DB when mode === "immediate".
 * ------------------------------------------------------------------ */
const consumeImmediateMessages = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound("Conversation not found.");

  const isMember = conversation.participants.map(String).includes(String(req.user._id));
  if (!isMember) throw ApiError.forbidden("You are not a participant of this conversation.");

  if (conversation.disappearMode !== "immediate") {
    return ApiResponse.ok(res, { deletedIds: [] }, "Not in immediate mode.");
  }

  const seenUnsaved = await Message.find({
    conversation: conversationId,
    isRead: true,
    "savedBy.0": { $exists: false }
  })
    .select("_id")
    .lean();

  const deletedIds = seenUnsaved.map((m) => m._id);
  if (deletedIds.length > 0) {
    await Message.deleteMany({ _id: { $in: deletedIds } });
    await syncAfterDeletion(conversation, deletedIds);
  }

  return ApiResponse.ok(res, { deletedIds: deletedIds.map(String) }, "Seen messages deleted.");
});

/** -------------------------------------------------------------------
 * POST /api/v1/messages/conversations/:conversationId/messages/:messageId/view-snap
 * Protected. One-time Quick Snap view: burns & deletes from DB once viewed by recipient.
 * ------------------------------------------------------------------ */
const viewQuickSnap = asyncHandler(async (req, res) => {
  const { conversationId, messageId } = req.params;
  const { consume = false } = req.body || {};

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound("Conversation not found.");

  const isMember = conversation.participants.map(String).includes(String(req.user._id));
  if (!isMember) throw ApiError.forbidden("You are not a participant of this conversation.");

  const message = await Message.findOne({ _id: messageId, conversation: conversationId });
  if (!message) {
    return ApiResponse.ok(res, { deleted: true, messageId }, "Quick Snap already disappeared.");
  }

  const isSender = String(message.sender) === String(req.user._id);

  // If recipient is opening or finishing viewing, or consume=true from viewer -> delete forever
  if (!isSender && consume) {
    await Message.deleteOne({ _id: message._id });
    await syncAfterDeletion(conversation, [message._id]);
    return ApiResponse.ok(res, { deleted: true, messageId: String(message._id) }, "Quick Snap disappeared.");
  }

  if (!isSender) {
    message.snapViewed = true;
    message.isRead = true;
    message.seenAt = new Date();
    if (!message.snapViewedBy.some((id) => String(id) === String(req.user._id))) {
      message.snapViewedBy.push(req.user._id);
    }
    await message.save();
  }

  return ApiResponse.ok(res, { deleted: false, messageId: String(message._id) }, "Quick Snap opened.");
});

module.exports = {
  openConversation,
  getConversations,
  getMessages,
  sendMessage,
  toggleSaveMessage,
  getChatAccess,
  updateDisappearMode,
  consumeImmediateMessages,
  viewQuickSnap
};
