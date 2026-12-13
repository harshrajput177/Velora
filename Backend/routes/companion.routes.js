const express = require("express");
const router = express.Router();
const {
  getAllCompanions, getAvailableNow, getCompanionById,
  createCompanion, updateCompanion, deleteCompanion,
  addPhoto, deletePhoto, getCompanionMoments,
  getPhotoInteractions, togglePhotoLike, addPhotoComment,
  toggleCommentLike, deletePhotoComment
} = require("../controllers/companion.controller");
const { protect, optionalAuth, isAdmin } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");
const { commentLimiter } = require("../middleware/rateLimiter.middleware");

// Public (optional auth for personalization)
router.get("/", optionalAuth, getAllCompanions);
router.get("/available-now", optionalAuth, getAvailableNow);
router.get("/moments", optionalAuth, getCompanionMoments);
router.get("/:id/photo-interactions", optionalAuth, getPhotoInteractions);
router.get("/:id", optionalAuth, getCompanionById);

// Admin only
router.post("/", protect, isAdmin, validate(validators.createCompanion), createCompanion);
router.patch("/:id", protect, updateCompanion);
router.delete("/:id", protect, isAdmin, deleteCompanion);

// Photo management & Instagram-style interactions
router.post("/:id/photos", protect, addPhoto);
router.post("/:id/photos/like", protect, togglePhotoLike);
router.post("/:id/photos/comment", protect, commentLimiter, addPhotoComment);
router.post("/:id/photos/comment/:commentId/like", protect, toggleCommentLike);
router.delete("/:id/photos/comment/:commentId", protect, deletePhotoComment);
router.delete("/:id/photos/:photoIndex", protect, deletePhoto);

module.exports = router;
