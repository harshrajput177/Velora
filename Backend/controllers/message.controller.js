const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");

/** -------------------------------------------------------------------
 * POST /api/v1/messages/conversations
 * Protected. Open or find existing conversation with a companion.
 * ------------------------------------------------------------------ */
const openConversation = asyncHandler(async (req, res) => {
  const { companionId } = req.body;
  if (!companionId) throw ApiError.badRequest("companionId is required.");

  const isObjectId = /^[a-f\d]{24}$/i.test(companionId);
  const companion = isObjectId
    ? await Companion.findById(companionId)
    : await Companion.findOne({ customId: companionId });

  if (!companion) throw ApiError.notFound("Companion not found.");

  // If companion is linked to a User, that user is the second participant
  const companionUserId = companion.user;

  let conversation;
  if (companionUserId) {
    conversation = await Conversation.findOne({
      participants: { $all: [req.user._id, companionUserId] }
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

  await conversation.populate("companion", "firstName photos area");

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
    .populate("companion", "firstName photos area availableNow rating")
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
  const { text } = req.body;

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound("Conversation not found.");

  const isMember = conversation.participants
    .map((p) => p.toString())
    .includes(req.user._id.toString());
  if (!isMember) throw ApiError.forbidden("You cannot send messages in this conversation.");

  const message = await Message.create({
    conversation: conversationId,
    sender: req.user._id,
    text: text.trim()
  });

  // Update conversation's lastMessage snapshot
  conversation.lastMessage = {
    text: message.text,
    sender: req.user._id,
    createdAt: message.createdAt
  };
  await conversation.save();

  await message.populate("sender", "email role");

  return ApiResponse.created(res, { message }, "Message sent.");
});

module.exports = { openConversation, getConversations, getMessages, sendMessage };
