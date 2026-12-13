const mongoose = require("mongoose");
const User = require("../models/User");
const Companion = require("../models/Companion");

const ids = (arr) => (arr || []).map((x) => String(x?._id || x));

/**
 * Everyone hidden from `user`: people they blocked and people who blocked them.
 * Ids can be user ids or companion-profile ids (seeded companions have no user).
 */
const hiddenIdsFor = async (user) => {
  if (!user?._id) return new Set();
  const blockedMe = await User.find({ blockedUsers: user._id }).select("_id").lean();
  return new Set([...ids(user.blockedUsers), ...blockedMe.map((u) => String(u._id))]);
};

/** The ids a companion profile can be referred to by: its own id and its owner's user id. */
const companionKeys = (c) =>
  [c?._id, c?.user?._id || c?.user].filter(Boolean).map(String);

/** True if either side has blocked the other. `me` is a user document. */
const isBlockedBetween = async (me, otherIds) => {
  if (!me?._id) return false;
  const others = (Array.isArray(otherIds) ? otherIds : [otherIds]).filter(Boolean).map(String);
  if (others.length === 0) return false;
  const mine = new Set(ids(me.blockedUsers));
  if (others.some((o) => mine.has(o))) return true;
  const validOthers = others.filter((o) => mongoose.Types.ObjectId.isValid(o));
  if (validOthers.length === 0) return false;
  const theyBlockedMe = await User.exists({ _id: { $in: validOthers }, blockedUsers: me._id });
  return Boolean(theyBlockedMe);
};

/** Mongo filter pieces that drop hidden companions from a Companion query. */
const companionVisibilityFilter = async (user) => {
  if (!user?._id) return {};
  const hidden = [...(await hiddenIdsFor(user))];
  return {
    user: { $nin: [user._id, ...hidden] },
    ...(hidden.length ? { _id: { $nin: hidden } } : {})
  };
};

/** Finds the user or companion profile a target id refers to. */
const resolveTarget = async (targetId) => {
  if (!mongoose.Types.ObjectId.isValid(targetId)) return null;
  const user = await User.findById(targetId).select("_id username firstName lastName photos").lean();
  if (user) {
    const companion = await Companion.findOne({ user: user._id }).select("_id").lean();
    return { id: String(user._id), userId: String(user._id), companionId: companion ? String(companion._id) : null, doc: user };
  }
  const companion = await Companion.findById(targetId).select("_id user firstName lastName photos").lean();
  if (companion) {
    return {
      id: String(companion._id),
      userId: companion.user ? String(companion.user) : null,
      companionId: String(companion._id),
      doc: companion
    };
  }
  return null;
};

module.exports = { ids, hiddenIdsFor, companionKeys, isBlockedBetween, companionVisibilityFilter, resolveTarget };
