const Connection = require("../models/Connection");
const User = require("../models/User");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { emitEvent } = require("../socket");
const { resolveTarget, isBlockedBetween, hiddenIdsFor } = require("../utils/social");
const { findBetween, connectionCount } = require("../utils/connections");

const isVideo = (url) => /\/video\/upload\/|\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(url || ""));
const firstPhoto = (photos) => (photos || []).find((p) => p && !isVideo(p)) || (photos || [])[0] || "";
const ACCEPTED_FEED_DAYS = 7;

/** Public card for a list of user ids: name, @username, photo and companion profile id. */
const summarize = async (userIds) => {
  const unique = [...new Set(userIds.map(String))];
  if (unique.length === 0) return new Map();
  const [users, companions] = await Promise.all([
    User.find({ _id: { $in: unique } }).select("_id username firstName lastName photos").lean(),
    Companion.find({ user: { $in: unique } }).select("_id user firstName lastName photos").lean()
  ]);
  const compByUser = new Map(companions.map((c) => [String(c.user), c]));
  return new Map(
    users.map((u) => {
      const c = compByUser.get(String(u._id));
      return [
        String(u._id),
        {
          userId: String(u._id),
          companionId: c ? String(c._id) : null,
          username: u.username || "",
          name:
            `${c?.firstName || u.firstName || ""} ${c?.lastName || u.lastName || ""}`.trim() || "Member",
          photo: firstPhoto(c?.photos?.length ? c.photos : u.photos)
        }
      ];
    })
  );
};

const statusFor = (doc, me) => {
  if (!doc) return "none";
  if (doc.status === "accepted") return "connected";
  return String(doc.requester) === String(me) ? "outgoing" : "incoming";
};

/** Resolves the target and refuses self, profiles with no account, and blocked pairs. */
const connectableTarget = async (req) => {
  const target = await resolveTarget(req.params.targetId);
  if (!target) throw ApiError.notFound("Profile not found.");
  const me = String(req.user._id);
  if (target.userId === me || target.id === me) throw ApiError.badRequest("You can't connect with yourself.");
  if (!target.userId) throw ApiError.badRequest("This profile isn't taking connect requests yet.");
  if (await isBlockedBetween(req.user, [target.userId, target.companionId].filter(Boolean))) {
    throw ApiError.forbidden("You can't connect with this person.");
  }
  return target;
};

const respond = async (res, target, status, message) =>
  ApiResponse.ok(
    res,
    { targetId: target.id, userId: target.userId, status, count: await connectionCount(target.userId) },
    message
  );

/** -------------------------------------------------------------------
 * GET /api/v1/connections/status/:targetId
 * Public. The profile's connect count (only the number, never the list)
 * and, when signed in, where you stand with them.
 * ------------------------------------------------------------------ */
const getStatus = asyncHandler(async (req, res) => {
  const target = await resolveTarget(req.params.targetId);
  if (!target) throw ApiError.notFound("Profile not found.");
  if (req.user && (await isBlockedBetween(req.user, [target.userId, target.companionId].filter(Boolean)))) {
    throw ApiError.notFound("Profile not found.");
  }

  let status = "none";
  if (req.user) {
    const me = String(req.user._id);
    if (target.userId === me || target.id === me) status = "self";
    else if (target.userId) status = statusFor(await findBetween(me, target.userId), me);
  }

  return ApiResponse.ok(
    res,
    {
      targetId: target.id,
      userId: target.userId,
      connectable: Boolean(target.userId),
      status,
      count: await connectionCount(target.userId)
    },
    "Connect status."
  );
});

/** -------------------------------------------------------------------
 * POST /api/v1/connections/:targetId
 * Send a connect request. If they already asked you, this accepts it.
 * ------------------------------------------------------------------ */
const sendRequest = asyncHandler(async (req, res) => {
  const target = await connectableTarget(req);
  const me = String(req.user._id);

  let doc = await findBetween(me, target.userId);
  if (doc?.status === "accepted") return respond(res, target, "connected", "You're already connected.");
  if (doc && String(doc.requester) === me) return respond(res, target, "outgoing", "Request already sent.");

  if (doc) {
    // they asked first: saying "connect" back accepts it
    doc.status = "accepted";
    doc.acceptedAt = new Date();
    await doc.save();
    const card = (await summarize([me])).get(me);
    emitEvent("connect:accepted", { from: card }, `user:${target.userId}`);
    return respond(res, target, "connected", "You're now connected.");
  }

  try {
    doc = await Connection.create({ requester: me, recipient: target.userId });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    doc = await findBetween(me, target.userId);
    return respond(res, target, statusFor(doc, me), "Request already sent.");
  }

  const card = (await summarize([me])).get(me);
  emitEvent("connect:request", { from: card, at: doc.createdAt }, `user:${target.userId}`);
  return respond(res, target, "outgoing", "Connect request sent.");
});

/** POST /api/v1/connections/:targetId/accept */
const acceptRequest = asyncHandler(async (req, res) => {
  const target = await connectableTarget(req);
  const doc = await Connection.findOne({
    requester: target.userId,
    recipient: req.user._id,
    status: "pending"
  });
  if (!doc) throw ApiError.notFound("This request is no longer pending.");

  doc.status = "accepted";
  doc.acceptedAt = new Date();
  await doc.save();

  const me = String(req.user._id);
  const card = (await summarize([me])).get(me);
  emitEvent("connect:accepted", { from: card }, `user:${target.userId}`);
  return respond(res, target, "connected", "You're now connected.");
});

/** POST /api/v1/connections/:targetId/decline — the requester isn't told. */
const declineRequest = asyncHandler(async (req, res) => {
  const target = await resolveTarget(req.params.targetId);
  if (!target?.userId) throw ApiError.notFound("Profile not found.");
  await Connection.deleteOne({ requester: target.userId, recipient: req.user._id, status: "pending" });
  return respond(res, target, "none", "Request removed.");
});

/** DELETE /api/v1/connections/:targetId — cancel your request or remove a connect. */
const removeConnection = asyncHandler(async (req, res) => {
  const target = await resolveTarget(req.params.targetId);
  if (!target?.userId) throw ApiError.notFound("Profile not found.");
  const me = req.user._id;
  await Connection.deleteOne({
    $or: [
      { requester: me, recipient: target.userId },
      { requester: target.userId, recipient: me, status: "accepted" }
    ]
  });
  return respond(res, target, "none", "Connection removed.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/connections/requests
 * Requests waiting for you, plus people who accepted yours this week.
 * ------------------------------------------------------------------ */
const getRequests = asyncHandler(async (req, res) => {
  const me = req.user._id;
  const since = new Date(Date.now() - ACCEPTED_FEED_DAYS * 24 * 60 * 60 * 1000);
  const [incoming, accepted, count, hidden] = await Promise.all([
    Connection.find({ recipient: me, status: "pending" }).sort({ createdAt: -1 }).limit(100).lean(),
    Connection.find({ requester: me, status: "accepted", acceptedAt: { $gte: since } })
      .sort({ acceptedAt: -1 })
      .limit(50)
      .lean(),
    connectionCount(me),
    hiddenIdsFor(req.user)
  ]);

  const cards = await summarize([...incoming.map((c) => c.requester), ...accepted.map((c) => c.recipient)]);
  const visible = (card) =>
    card && !hidden.has(card.userId) && !(card.companionId && hidden.has(card.companionId));

  const requests = incoming
    .map((c) => ({ ...cards.get(String(c.requester)), at: c.createdAt }))
    .filter(visible);
  const acceptedList = accepted
    .map((c) => ({ ...cards.get(String(c.recipient)), at: c.acceptedAt }))
    .filter(visible);

  return ApiResponse.ok(res, { requests, accepted: acceptedList, count }, "Connect requests.");
});

module.exports = {
  getStatus,
  sendRequest,
  acceptRequest,
  declineRequest,
  removeConnection,
  getRequests
};
