const express = require("express");
const router = express.Router();
const {
  register, login, logout,
  refreshAccessToken, getMe, changePassword
} = require("../controllers/auth.controller");
const { protect } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");
const { authLimiter } = require("../middleware/rateLimiter.middleware");

// Public
router.post("/register", authLimiter, validate(validators.register), register);
router.post("/login", authLimiter, validate(validators.login), login);
router.post("/refresh-token", refreshAccessToken);

// Protected
router.post("/logout", protect, logout);
router.get("/me", protect, getMe);
router.patch("/change-password", protect, changePassword);

module.exports = router;
