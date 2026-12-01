const express = require("express");
const router = express.Router();
const {
  createReview, getCompanionReviews,
  getMyReviews, deleteReview
} = require("../controllers/review.controller");
const { protect, isAdmin } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");

// Public
router.get("/companion/:companionId", getCompanionReviews);

// Protected
router.post("/", protect, validate(validators.createReview), createReview);
router.get("/my", protect, getMyReviews);
router.delete("/:id", protect, isAdmin, deleteReview);

module.exports = router;
