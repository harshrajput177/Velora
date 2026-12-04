const express = require("express");
const router = express.Router();
const { getMatches, createMatch, deleteMatch } = require("../controllers/match.controller");
const { protect } = require("../middleware/auth.middleware");

router.use(protect);

router.get("/", getMatches);
router.post("/", createMatch);
router.delete("/:companionId", deleteMatch);

module.exports = router;
