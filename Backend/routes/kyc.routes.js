const express = require("express");
const router = express.Router();
const {
  submitKyc, getMyKycStatus, getAllKyc, reviewKyc
} = require("../controllers/kyc.controller");
const { protect, isAdmin } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");

router.use(protect);

router.post("/submit", validate(validators.submitKyc), submitKyc);
router.get("/my-status", getMyKycStatus);

// Admin
router.get("/all", isAdmin, getAllKyc);
router.patch("/:id/review", isAdmin, reviewKyc);

module.exports = router;
