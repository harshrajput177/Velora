const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

const requireDb = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      statusCode: 503,
      message:
        "MongoDB Atlas is disconnected. Please whitelist your IP (or 0.0.0.0/0) in MongoDB Atlas Network Access."
    });
  }
  next();
};

router.use("/auth", requireDb, require("./auth.routes"));
router.use("/companions", requireDb, require("./companion.routes"));
router.use("/bookings", requireDb, require("./booking.routes"));
router.use("/reviews", requireDb, require("./review.routes"));
router.use("/wallet", requireDb, require("./wallet.routes"));
router.use("/messages", requireDb, require("./message.routes"));
router.use("/kyc", requireDb, require("./kyc.routes"));
router.use("/dates", requireDb, require("./dateRequest.routes"));
router.use("/matches", requireDb, require("./match.routes"));
router.use("/admin", requireDb, require("./admin.routes"));
router.use("/stories", requireDb, require("./story.routes"));
router.use("/social", requireDb, require("./social.routes"));
router.use("/connections", requireDb, require("./connection.routes"));
router.use("/upload", require("./upload.routes"));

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
