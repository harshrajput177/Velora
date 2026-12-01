const express = require("express");
const router = express.Router();
const {
  createBooking, getMyBookings, getBookingById,
  updateBookingStatus, cancelBooking, getBookingStats
} = require("../controllers/booking.controller");
const { protect, isAdmin } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");
const { bookingLimiter } = require("../middleware/rateLimiter.middleware");

router.use(protect);  // All booking routes require authentication

router.post("/", bookingLimiter, validate(validators.createBooking), createBooking);
router.get("/", getMyBookings);
router.get("/stats", getBookingStats);
router.get("/:id", getBookingById);
router.patch("/:id/status", isAdmin, updateBookingStatus);
router.patch("/:id/cancel", cancelBooking);

module.exports = router;
