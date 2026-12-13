const mongoose = require("mongoose");
const Connection = require("../models/Connection");

const pairFilter = (a, b) => ({
  $or: [
    { requester: a, recipient: b },
    { requester: b, recipient: a }
  ]
});

/** The connection document between two users, if any (pending or accepted). */
const findBetween = (a, b) => {
  if (!a || !b || !mongoose.Types.ObjectId.isValid(a) || !mongoose.Types.ObjectId.isValid(b)) return null;
  return Connection.findOne(pairFilter(a, b));
};

const areConnected = async (a, b) => {
  if (!a || !b || String(a) === String(b)) return false;
  if (!mongoose.Types.ObjectId.isValid(a) || !mongoose.Types.ObjectId.isValid(b)) return false;
  return Boolean(await Connection.exists({ ...pairFilter(a, b), status: "accepted" }));
};

const connectionCount = (userId) => {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) return Promise.resolve(0);
  return Connection.countDocuments({
    status: "accepted",
    $or: [{ requester: userId }, { recipient: userId }]
  });
};

/** Set of user ids `userId` is connected with. */
const connectedIdsOf = async (userId) => {
  if (!userId) return new Set();
  const rows = await Connection.find({
    status: "accepted",
    $or: [{ requester: userId }, { recipient: userId }]
  })
    .select("requester recipient")
    .lean();
  const me = String(userId);
  return new Set(rows.map((r) => (String(r.requester) === me ? String(r.recipient) : String(r.requester))));
};

/** Removes every connection or request between two users (used when one blocks the other). */
const removeBetween = (a, b) => {
  if (!a || !b || !mongoose.Types.ObjectId.isValid(a) || !mongoose.Types.ObjectId.isValid(b)) return null;
  return Connection.deleteMany(pairFilter(a, b));
};

module.exports = { findBetween, areConnected, connectionCount, connectedIdsOf, removeBetween };
