const cloudinary = require("../config/cloudinary");

const ALLOWED_FOLDERS = new Set([
  "profiles",
  "messages",
  "moments",
  "kyc",
  "companions",
  "stories",
  "posts",
  "general"
]);

const resolveFolder = (folder) => {
  const clean = String(folder || "general").toLowerCase().trim();
  return `velora/${ALLOWED_FOLDERS.has(clean) ? clean : "general"}`;
};

const isCloudinaryUrl = (url) =>
  typeof url === "string" && url.includes("res.cloudinary.com");

const isDataUri = (str) =>
  typeof str === "string" && /^data:image\/[a-zA-Z0-9+.-]+;base64,/.test(str);

/**
 * Upload a file Buffer (from multer memoryStorage) to Cloudinary.
 */
const uploadBuffer = (buffer, folder = "general", options = {}) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: resolveFolder(folder),
        resource_type: "image",
        transformation: [{ quality: "auto", fetch_format: "auto" }],
        ...options
      },
      (err, result) => {
        if (err) return reject(err);
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType: result.resource_type,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes
        });
      }
    );
    stream.end(buffer);
  });

/**
 * Upload a base64 Data URI or external image URL to Cloudinary.
 * If already a Cloudinary URL, returns it as-is.
 */
const uploadSource = async (source, folder = "general", options = {}) => {
  if (!source || typeof source !== "string") return null;
  if (isCloudinaryUrl(source)) {
    return { url: source, publicId: null };
  }

  const result = await cloudinary.uploader.upload(source, {
    folder: resolveFolder(folder),
    resource_type: "image",
    transformation: [{ quality: "auto", fetch_format: "auto" }],
    ...options
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    width: result.width,
    height: result.height,
    format: result.format,
    bytes: result.bytes
  };
};

/**
 * Ensure an image string (base64 data URI or URL) is stored on Cloudinary.
 * Returns the Cloudinary secure_url.
 */
const ensureCloudinaryUrl = async (value, folder = "general") => {
  if (!value || typeof value !== "string") return value;
  if (isCloudinaryUrl(value)) return value;
  if (isDataUri(value)) {
    const uploaded = await uploadSource(value, folder);
    return uploaded?.url || value;
  }
  return value;
};

/**
 * Delete an image from Cloudinary by publicId.
 */
const deleteImage = async (publicId) => {
  if (!publicId) return null;
  return cloudinary.uploader.destroy(publicId, { resource_type: "image" });
};

module.exports = {
  uploadBuffer,
  uploadSource,
  ensureCloudinaryUrl,
  deleteImage,
  isCloudinaryUrl,
  isDataUri
};
