const express = require("express");
const router = express.Router();
const {
  openConversation, getConversations,
  getMessages, sendMessage, toggleSaveMessage, getChatAccess
} = require("../controllers/message.controller");
const { protect, requirePremium } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");

router.use(protect);

router.post("/conversations", requirePremium, openConversation);
router.get("/conversations", getConversations);
router.get("/conversations/:conversationId/messages", getMessages);
router.get("/conversations/:conversationId/access", getChatAccess);
router.post("/conversations/:conversationId/messages", requirePremium, validate(validators.sendMessage), sendMessage);
router.patch("/conversations/:conversationId/messages/:messageId/save", toggleSaveMessage);

module.exports = router;
