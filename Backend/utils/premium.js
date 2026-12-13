const Wallet = require("../models/Wallet");
const { ROLES } = require("../config/constants");

/** True when the user has an active, unexpired subscription (admins always pass). */
const isPremiumUser = async (userOrId) => {
  if (!userOrId) return false;
  if (typeof userOrId === "object" && userOrId.role === ROLES.ADMIN) return true;
  const userId = userOrId?._id || userOrId;
  const wallet = await Wallet.findOne({ user: userId }).select("subscription").lean();
  const sub = wallet?.subscription;
  return Boolean(sub && sub.active === true && sub.expiresAt && new Date(sub.expiresAt) > new Date());
};

module.exports = { isPremiumUser };
