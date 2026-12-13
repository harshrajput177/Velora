const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const {
  uploadBuffer,
  uploadSource,
  deleteImage
} = require("../services/cloudinaryService");

// Posts and stories: photos or videos, 10 MB max (multer enforces the same cap
// for multipart uploads; this also covers base64 bodies).
const MAX_BYTES = 10 * 1024 * 1024;

const base64Bytes = (dataUri) => {
  const comma = dataUri.indexOf(",");
  if (!dataUri.startsWith("data:") || comma === -1) return 0;
  const b64 = dataUri.slice(comma + 1);
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
};

const assertSize = (bytes) => {
  if (bytes > MAX_BYTES) {
    throw ApiError.badRequest("Photos and videos must be 10 MB or smaller.");
  }
};

const isVideoFile = (file) => String(file?.mimetype || "").startsWith("video/");

const bufferOptions = (file) =>
  isVideoFile(file)
    ? { resource_type: "video", transformation: [{ quality: "auto" }] }
    : {};

/**
 * POST /api/v1/upload/image
 * Accepts either multipart/form-data (`image` file) OR JSON (`{ image: "data:image/...", folder }`).
 */
const uploadSingleImage = asyncHandler(async (req, res) => {
  const folder = req.body?.folder || req.query?.folder || "general";

  if (req.file && req.file.buffer) {
    assertSize(req.file.size || req.file.buffer.length);
    const uploaded = await uploadBuffer(req.file.buffer, folder, bufferOptions(req.file));
    return ApiResponse.created(res, uploaded, "Image uploaded to Cloudinary.");
  }

  const rawImage = req.body?.image;
  if (rawImage && typeof rawImage === "string") {
    assertSize(base64Bytes(rawImage));
    const uploaded = await uploadSource(rawImage, folder);
    return ApiResponse.created(res, uploaded, "Image uploaded to Cloudinary.");
  }

  throw ApiError.badRequest("Please provide an image file or base64 image string.");
});

/**
 * POST /api/v1/upload/images
 * Upload up to 6 images via multipart/form-data (`images` field).
 */
const uploadMultipleImages = asyncHandler(async (req, res) => {
  const folder = req.body?.folder || req.query?.folder || "general";
  const files = req.files || [];

  if (files.length === 0) {
    throw ApiError.badRequest("Please attach at least one image file.");
  }

  files.forEach((file) => assertSize(file.size || file.buffer.length));

  const results = await Promise.all(
    files.map((file) => uploadBuffer(file.buffer, folder, bufferOptions(file)))
  );

  return ApiResponse.created(
    res,
    { images: results },
    `${results.length} image(s) uploaded to Cloudinary.`
  );
});

/**
 * DELETE /api/v1/upload
 * Body: { publicId }
 */
const removeImage = asyncHandler(async (req, res) => {
  const { publicId } = req.body || {};
  if (!publicId) {
    throw ApiError.badRequest("publicId is required.");
  }

  const result = await deleteImage(publicId);
  return ApiResponse.ok(res, { result }, "Image deleted from Cloudinary.");
});

module.exports = {
  uploadSingleImage,
  uploadMultipleImages,
  removeImage
};
