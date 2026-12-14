const multer = require("multer");
const ApiError = require("../utils/ApiError");

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "video/mp4",
  "video/webm",
  "video/quicktime"
]);

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const mime = String(file?.mimetype || "").toLowerCase();
  if (ALLOWED_MIME_TYPES.has(mime) || mime.startsWith("image/")) {
    cb(null, true);
  } else {
    cb(ApiError.badRequest("Only photos (JPG, PNG, WEBP, GIF, HEIC) or videos (MP4, WEBM, MOV) are allowed."), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10 MB per photo or video
  }
});

module.exports = upload;
