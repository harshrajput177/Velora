const express = require("express");
const router = express.Router();
const {
<<<<<<< HEAD
  getStatusBatch,
=======
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
  getStatus,
  sendRequest,
  acceptRequest,
  declineRequest,
  removeConnection,
  getRequests
} = require("../controllers/connection.controller");
const { protect, optionalAuth } = require("../middleware/auth.middleware");
<<<<<<< HEAD
const { connectLimiter } = require("../middleware/rateLimiter.middleware");

router.get("/status", optionalAuth, getStatusBatch);
router.get("/status/:targetId", optionalAuth, getStatus);
router.get("/requests", protect, getRequests);
router.post("/:targetId", protect, connectLimiter, sendRequest);
=======

router.get("/status/:targetId", optionalAuth, getStatus);
router.get("/requests", protect, getRequests);
router.post("/:targetId", protect, sendRequest);
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
router.post("/:targetId/accept", protect, acceptRequest);
router.post("/:targetId/decline", protect, declineRequest);
router.delete("/:targetId", protect, removeConnection);

module.exports = router;
