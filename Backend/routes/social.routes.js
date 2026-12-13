const express = require("express");
const router = express.Router();
const { protect, optionalAuth } = require("../middleware/auth.middleware");
const {
  searchPeople,
  getExplore,
  getPrefs,
  setInterest,
  blockProfile,
  unblockProfile,
  getBlocked,
  getPublicProfile
} = require("../controllers/social.controller");

router.get("/search", optionalAuth, searchPeople);
router.get("/explore", optionalAuth, getExplore);
router.get("/profile/:targetId", optionalAuth, getPublicProfile);
router.get("/prefs", protect, getPrefs);
router.get("/blocked", protect, getBlocked);
router.post("/interest/:targetId", protect, setInterest);
router.post("/block/:targetId", protect, blockProfile);
router.delete("/block/:targetId", protect, unblockProfile);

module.exports = router;
