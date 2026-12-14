import { PRIMARY_API_URL, LOCAL_API_URL } from "../config/apiConfig";
import { STORAGE_KEYS } from "../utils/mockStorage";

const postWithFallback = async (path, optionsBuilder) => {
  const urls = [PRIMARY_API_URL, LOCAL_API_URL].filter(Boolean);
  let lastError = null;

  for (const base of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const opts = optionsBuilder();
      const res = await fetch(`${base}${path}`, { ...opts, signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        return data.data;
      }
      lastError = new Error(data?.message || `Upload failed (${res.status})`);
      // If it's a 4xx validation error (other than 404/408), don't retry fallback
      if (res.status >= 400 && res.status < 500 && res.status !== 404 && res.status !== 408) break;
    } catch (err) {
      lastError = err?.name === "AbortError" ? new Error("Upload timed out. Please try again.") : err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error("Image upload failed. Please try again.");
};

/**
 * Upload a File object to Cloudinary via Backend `/api/v1/upload/image`.
 */
export const uploadImageToCloudinary = async (file, folder = "general") => {
  if (!file) throw new Error("No image file selected.");

  return postWithFallback("/upload/image", () => {
    const formData = new FormData();
    formData.append("image", file);
    formData.append("folder", folder);
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    return { method: "POST", headers, body: formData };
  });
};

/**
 * Upload a base64 Data URI or image URL to Cloudinary via Backend.
 */
export const uploadSourceToCloudinary = async (imageSource, folder = "general") => {
  if (!imageSource) throw new Error("No image provided.");
  if (imageSource.includes("res.cloudinary.com")) {
    return { url: imageSource, publicId: null };
  }

  return postWithFallback("/upload/image", () => {
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    const headers = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
    return {
      method: "POST",
      headers,
      body: JSON.stringify({ image: imageSource, folder })
    };
  });
};
