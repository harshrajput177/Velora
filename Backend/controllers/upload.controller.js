const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const {
  uploadBuffer,
  uploadSource,
  deleteImage
} = require("../services/cloudinaryService");

/**
 * POST /api/v1/upload/image
 * Accepts either multipart/form-data (`image` file) OR JSON (`{ image: "data:image/...", folder }`).
 */
const uploadSingleImage = asyncHandler(async (req, res) => {
  const folder = req.body?.folder || req.query?.folder || "general";

  if (req.file && req.file.buffer) {
    const uploaded = await uploadBuffer(req.file.buffer, folder);
    return ApiResponse.created(res, uploaded, "Image uploaded to Cloudinary.");
  }

  const rawImage = req.body?.image;
  if (rawImage && typeof rawImage === "string") {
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

  const results = await Promise.all(
    files.map((file) => uploadBuffer(file.buffer, folder))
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
