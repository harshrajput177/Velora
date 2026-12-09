const express = require("express");
const router = express.Router();
const storyController = require("../controllers/story.controller");
const { protect, optionalAuth } = require("../middleware/auth.middleware");

router.get("/", optionalAuth, storyController.getStories);
router.post("/", protect, storyController.createStory);
router.post("/:storyId/view", protect, storyController.viewStory);
router.post("/:storyId/like", protect, storyController.toggleStoryLike);
router.delete("/:storyId", protect, storyController.deleteStory);

module.exports = router;
