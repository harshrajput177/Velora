const express = require("express");
const router = express.Router();
const {
  createDateRequest, getMyDateRequests, respondToDateRequest
} = require("../controllers/dateRequest.controller");
const { protect } = require("../middleware/auth.middleware");
const { validate, validators } = require("../middleware/validate.middleware");

router.use(protect);

router.post("/", validate(validators.createDateRequest), createDateRequest);
router.get("/my", getMyDateRequests);
router.patch("/:id/respond", respondToDateRequest);

module.exports = router;
