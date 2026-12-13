/** True when a media URL points at a video (Cloudinary video asset or a video file). */
export const isVideoUrl = (url) =>
  typeof url === "string" &&
  (/^data:video\//.test(url) ||
    /\/video\/upload\//.test(url) ||
    /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url));

/** First photo in a list, skipping videos (used for avatars and card covers). */
export const firstPhoto = (list, fallback = "") =>
  (Array.isArray(list) ? list.find((u) => u && !isVideoUrl(u)) : null) || fallback;

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const STORY_MAX_SECONDS = 15;

const fmt = (n) => Number(n).toFixed(2);

/**
 * URL that plays only [start, end] of a video.
 * Cloudinary trims on delivery (so_ = start offset, eo_ = end offset), so viewers
 * download just that part. Other URLs fall back to a media fragment (#t=start,end).
 */
export const trimmedVideoUrl = (url, start, end) => {
  if (!url) return url;
  if (/\/video\/upload\//.test(url)) {
    return url.replace("/video/upload/", `/video/upload/so_${fmt(start)},eo_${fmt(end)}/`);
  }
  return `${url.split("#")[0]}#t=${fmt(start)},${fmt(end)}`;
};

/** Reads a #t=start,end media fragment, if the URL has one. */
export const parseTimeFragment = (url) => {
  const m = typeof url === "string" && url.match(/#t=([\d.]+),([\d.]+)/);
  return m ? { start: Number(m[1]), end: Number(m[2]) } : null;
};
