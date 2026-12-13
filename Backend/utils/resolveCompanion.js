const Companion = require("../models/Companion");
const User = require("../models/User");
const { ROLES } = require("../config/constants");

/**
 * Build Companion document fields from a User record.
 */
const buildCompanionFromUser = (user) => ({
  user: user._id,
  firstName: user.firstName?.trim() || user.email?.split("@")[0] || "Member",
  lastName: user.lastName?.trim() || "",
  age: Math.max(18, Number(user.age) || 24),
  gender: ["FEMALE", "MALE", "OTHER"].includes(user.gender) ? user.gender : "FEMALE",
  city: user.city?.trim() || "Delhi NCR",
  area: user.area?.trim() || user.city?.trim() || "Connaught Place",
  bio: user.bio?.trim() || "",
  occupation: user.occupation?.trim() || "Velora Member",
  hourlyRate: Number(user.hourlyRate) >= 100 ? Number(user.hourlyRate) : 599,
  interests: Array.isArray(user.interests) ? user.interests : [],
  photos: Array.isArray(user.photos) ? user.photos.filter(Boolean) : [],
  availableNow: user.availableNow !== undefined ? Boolean(user.availableNow) : true,
  idProofVerified: Boolean(user.identityVerified || user.kycStatus === "VERIFIED")
});

/**
 * Ensure any registered non-admin Users without a Companion profile get one,
 * so every registered user appears on Home/Discover/AvailableNow feeds.
 */
const syncMissingUsersToCompanions = async () => {
  const existingUserIds = await Companion.distinct("user", { user: { $ne: null } });
  // Only members who uploaded a photo get a listing; nobody is shown with a stock picture
  const missingUsers = await User.find({
    role: { $ne: ROLES.ADMIN },
    _id: { $nin: existingUserIds },
    "photos.0": { $exists: true }
  }).lean();

  if (missingUsers.length === 0) return [];

  const docs = missingUsers.map(buildCompanionFromUser);
  return Companion.insertMany(docs, { ordered: false }).catch(() => []);
};

/**
 * Resolve a Companion by Companion._id, Companion.customId, or User._id.
 */
const resolveCompanionById = async (id) => {
  if (!id) return null;
  const isObjectId = /^[a-f\d]{24}$/i.test(id);

  let companion = isObjectId
    ? await Companion.findById(id)
    : await Companion.findOne({ customId: id });

  if (!companion && isObjectId) {
    companion = await Companion.findOne({ user: id });
    if (!companion) {
      const user = await User.findById(id).lean();
      if (user && user.role !== ROLES.ADMIN && Array.isArray(user.photos) && user.photos.length > 0) {
        companion = await Companion.create(buildCompanionFromUser(user));
      }
    }
  }

  return companion;
};

module.exports = {
  buildCompanionFromUser,
  syncMissingUsersToCompanions,
  resolveCompanionById
};
