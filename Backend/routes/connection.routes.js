const express = require("express");
const router = express.Router();
const {
  getStatus,
  sendRequest,
  acceptRequest,
  declineRequest,
  removeConnection,
  getRequests
} = require("../controllers/connection.controller");
const { protect, optionalAuth } = require("../middleware/auth.middleware");

router.get("/status/:targetId", optionalAuth, getStatus);
router.get("/requests", protect, getRequests);
router.post("/:targetId", protect, sendRequest);
router.post("/:targetId/accept", protect, acceptRequest);
router.post("/:targetId/decline", protect, declineRequest);
router.delete("/:targetId", protect, removeConnection);

module.exports = router;
