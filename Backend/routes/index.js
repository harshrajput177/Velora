/**
 * Central Route Registry
 * Mounts all domain routers under /api/v1/*
 */
const express = require("express");
const router = express.Router();

router.use("/auth", require("./auth.routes"));
router.use("/companions", require("./companion.routes"));
router.use("/bookings", require("./booking.routes"));
router.use("/reviews", require("./review.routes"));
router.use("/wallet", require("./wallet.routes"));
router.use("/messages", require("./message.routes"));
router.use("/kyc", require("./kyc.routes"));
router.use("/dates", require("./dateRequest.routes"));
router.use("/admin", require("./admin.routes"));

// Legacy location routes (from original server.js) — kept for backward compat
const { getNearbyPlaces, findCommonPlaces, validateCoordinates } = require("../services/locationService");

router.post("/locations/validate", (req, res) => {
  try {
    const { latitude, longitude } = req.body;
    validateCoordinates(parseFloat(latitude), parseFloat(longitude));
    res.json({ success: true, message: "Coordinates are valid", coordinates: { latitude, longitude } });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

router.get("/locations/nearby-places", async (req, res) => {
  try {
    const { venue, latitude, longitude, radius = 5, userLatitude, userLongitude } = req.query;
    const data = await getNearbyPlaces({
      venue,
      latitude: latitude ? parseFloat(latitude) : null,
      longitude: longitude ? parseFloat(longitude) : null,
      radius: parseInt(radius) || 5,
      userLatitude: userLatitude ? parseFloat(userLatitude) : null,
      userLongitude: userLongitude ? parseFloat(userLongitude) : null
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/locations/common-places", async (req, res) => {
  try {
    const { user1, user2, radiusKm = 10, venue } = req.body;
    const result = await findCommonPlaces(
      parseFloat(user1.latitude), parseFloat(user1.longitude),
      parseFloat(user2.latitude), parseFloat(user2.longitude),
      parseInt(radiusKm) || 10, venue
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
