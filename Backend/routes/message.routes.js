const express = require("express");
const router = express.Router();
const {
  openConversation, getConversations,
  getMessages, sendMessage, toggleSaveMessage, getChatAccess,
  updateDisappearMode, consumeImmediateMessages, viewQuickSnap
} = require("../controllers/message.controller");
const { protect, requirePremium } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");

router.use(protect);

router.post("/conversations", requirePremium, openConversation);
router.get("/conversations", getConversations);
router.get("/conversations/:conversationId/messages", getMessages);
router.get("/conversations/:conversationId/access", getChatAccess);
router.patch("/conversations/:conversationId/disappear-mode", updateDisappearMode);
router.post("/conversations/:conversationId/consume", consumeImmediateMessages);
router.post("/conversations/:conversationId/messages/:messageId/view-snap", viewQuickSnap);
router.post("/conversations/:conversationId/messages", requirePremium, validate(validators.sendMessage), sendMessage);
router.patch("/conversations/:conversationId/messages/:messageId/save", toggleSaveMessage);

module.exports = router;
