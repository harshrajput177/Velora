/**
 * When someone hasn't uploaded a photo we never show a stock picture of a
 * stranger. These draw a plain circle-friendly tile instead.
 */
const svgUri = (inner, bg = "#F1EAF4") =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="${bg}"/>${inner}</svg>`
  );

/** Neutral person shape, for places that don't know the name. */
export const PLACEHOLDER_AVATAR = svgUri(
  '<circle cx="100" cy="80" r="34" fill="#D9CCE0"/><path d="M38 182c6-38 32-58 62-58s56 20 62 58z" fill="#D9CCE0"/>'
);

const initialsOf = (name) =>
  String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/** The person's initials on a soft tile; falls back to the person shape. */
export const initialsAvatar = (name) => {
  const text = initialsOf(name).replace(/[^A-Z0-9ऀ-ॿ]/g, "");
  if (!text) return PLACEHOLDER_AVATAR;
  return svgUri(
    `<text x="100" y="100" dy=".35em" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="${
      text.length > 1 ? 76 : 88
    }" font-weight="700" fill="#7A5A88">${text}</text>`
  );
};
