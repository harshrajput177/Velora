const express = require("express");
const router = express.Router();
const upload = require("../middleware/upload.middleware");
const { optionalAuth } = require("../middleware/auth.middleware");
const {
  uploadSingleImage,
  uploadMultipleImages,
  removeImage
} = require("../controllers/upload.controller");

// Uses optionalAuth so both authenticated users and demo/offline sessions can upload images seamlessly
router.post("/image", optionalAuth, upload.single("image"), uploadSingleImage);
router.post("/images", optionalAuth, upload.array("images", 6), uploadMultipleImages);
router.delete("/", optionalAuth, removeImage);

module.exports = router;
