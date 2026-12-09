const express = require("express");
const router = express.Router();
const {
  openConversation, getConversations,
  getMessages, sendMessage
} = require("../controllers/message.controller");
const { protect, requirePremium } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");

router.use(protect);

router.post("/conversations", requirePremium, openConversation);
router.get("/conversations", getConversations);
router.get("/conversations/:conversationId/messages", getMessages);
router.post("/conversations/:conversationId/messages", requirePremium, validate(validators.sendMessage), sendMessage);

module.exports = router;
