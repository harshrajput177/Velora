const express = require("express");
const router = express.Router();
const {
  getAllCompanions, getAvailableNow, getCompanionById,
  createCompanion, updateCompanion, deleteCompanion,
  addPhoto, deletePhoto, getCompanionMoments
} = require("../controllers/companion.controller");
const { protect, optionalAuth, isAdmin } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");

// Public (optional auth for personalization)
router.get("/", optionalAuth, getAllCompanions);
router.get("/available-now", optionalAuth, getAvailableNow);
router.get("/moments", optionalAuth, getCompanionMoments);
router.get("/:id", optionalAuth, getCompanionById);

// Admin only
router.post("/", protect, isAdmin, validate(validators.createCompanion), createCompanion);
router.patch("/:id", protect, updateCompanion);
router.delete("/:id", protect, isAdmin, deleteCompanion);

// Photo management
router.post("/:id/photos", protect, addPhoto);
router.delete("/:id/photos/:photoIndex", protect, deletePhoto);

module.exports = router;
