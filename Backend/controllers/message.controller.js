const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { ensureCloudinaryUrl } = require("../services/cloudinaryService");
const { emitEvent } = require("../socket");
const { resolveCompanionById } = require("../utils/resolveCompanion");

/** -------------------------------------------------------------------
 * POST /api/v1/messages/conversations
 * Protected. Open or find existing conversation with a companion.
 * ------------------------------------------------------------------ */
const openConversation = asyncHandler(async (req, res) => {
  const { companionId } = req.body;
  if (!companionId) throw ApiError.badRequest("companionId is required.");

  const companion = await resolveCompanionById(companionId);

  if (!companion) throw ApiError.notFound("Companion not found.");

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
  await conversation.populate("participants", "firstName lastName photos email role");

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
    .populate("participants", "firstName lastName photos email role")
    .lean();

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

  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const messages = await Message.find({ conversation: conversationId })
    .sort({ createdAt: -1 })
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum)
    .populate("sender", "email role")
    .lean();

  // Mark unread as read
  await Message.updateMany(
    { conversation: conversationId, sender: { $ne: req.user._id }, isRead: false },
    { isRead: true }
  );

  return ApiResponse.ok(
    res,
    { messages: messages.reverse() },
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
  const { text = "", mediaUrl = "", mediaType = "text", isEphemeral = false, ephemeralDuration = 0, attachments = [] } = req.body;

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound("Conversation not found.");

  const isMember = conversation.participants
    .map((p) => p.toString())
    .includes(req.user._id.toString());
  if (!isMember) throw ApiError.forbidden("You cannot send messages in this conversation.");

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

  await message.populate("sender", "email role firstName lastName photos");

  const payload = message.toObject();
  emitEvent("chat:receive", payload, `convo:${conversationId}`);
  for (const participantId of conversation.participants) {
    emitEvent("chat:receive", payload, `user:${participantId.toString()}`);
  }

  return ApiResponse.created(res, { message: payload }, "Message sent.");
});

module.exports = { openConversation, getConversations, getMessages, sendMessage };
