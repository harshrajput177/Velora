const User = require("../models/User");
const Companion = require("../models/Companion");
const PhotoInteraction = require("../models/PhotoInteraction");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { ids, hiddenIdsFor, companionKeys, companionVisibilityFilter, resolveTarget, isBlockedBetween } = require("../utils/social");
const { removeBetween } = require("../utils/connections");

const isVideo = (url) => /\/video\/upload\/|\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(url || ""));
const firstPhoto = (photos) => (photos || []).find((p) => p && !isVideo(p)) || (photos || [])[0] || "";
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const assertNotSelf = (req, target) => {
  const me = String(req.user._id);
  if (target.userId === me || target.id === me) {
    throw ApiError.badRequest("You can't do that to your own profile.");
  }
};

/** -------------------------------------------------------------------
 * GET /api/v1/social/search?q=
 * People by name or @username. Blocked people (either way) never show up.
 * ------------------------------------------------------------------ */
const searchPeople = asyncHandler(async (req, res) => {
  const raw = String(req.query.q || "").trim().replace(/^@/, "").slice(0, 40);
  if (!raw) return ApiResponse.ok(res, { people: [] }, "Type a name or username.");

  const rx = new RegExp(escapeRegex(raw), "i");
  const prefix = new RegExp(`^${escapeRegex(raw)}`, "i");
  const hidden = [...(await hiddenIdsFor(req.user))];
  const me = req.user?._id ? [req.user._id] : [];

  const [users, companions] = await Promise.all([
    User.find({
      _id: { $nin: [...me, ...hidden] },
      $or: [{ username: rx }, { firstName: rx }, { lastName: rx }]
    })
      .select("_id username firstName lastName photos city role")
      .limit(20)
      .lean(),
    Companion.find({
      ...(await companionVisibilityFilter(req.user)),
      $or: [{ firstName: rx }, { lastName: rx }]
    })
      .select("_id user firstName lastName photos city area")
      .limit(20)
      .lean()
  ]);

  const byUser = new Map(companions.filter((c) => c.user).map((c) => [String(c.user), c]));
  const people = [];
  const seen = new Set();

  users.forEach((u) => {
    const c = byUser.get(String(u._id));
    people.push({
      id: String(u._id),
      userId: String(u._id),
      companionId: c ? String(c._id) : null,
      username: u.username || "",
      name: `${u.firstName || ""} ${u.lastName || ""}`.trim() || "Member",
      photo: firstPhoto(c?.photos?.length ? c.photos : u.photos),
      city: c?.area || u.city || "",
      isCompanion: Boolean(c)
    });
    seen.add(String(u._id));
    if (c) seen.add(String(c._id));
  });

  companions.forEach((c) => {
    if (seen.has(String(c._id)) || (c.user && seen.has(String(c.user)))) return;
    people.push({
      id: c.user ? String(c.user) : String(c._id),
      userId: c.user ? String(c.user) : null,
      companionId: String(c._id),
      username: "",
      name: `${c.firstName || ""} ${c.lastName || ""}`.trim(),
      photo: firstPhoto(c.photos),
      city: c.area || c.city || "",
      isCompanion: true
    });
  });

  // exact username / name-prefix matches first
  const score = (p) =>
    (p.username && p.username.toLowerCase() === raw.toLowerCase() ? 0 : 2) -
    (prefix.test(p.username) || prefix.test(p.name) ? 1 : 0);
  people.sort((a, b) => score(a) - score(b));

  return ApiResponse.ok(res, { people: people.slice(0, 20) }, "Search results.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/social/explore?page=1&limit=30
 * Posts grid. "Interested" profiles first, "Not interested" and blocked hidden.
 * ------------------------------------------------------------------ */
const getExplore = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(60, Math.max(6, parseInt(req.query.limit, 10) || 30));

  const notInterested = new Set(ids(req.user?.notInterestedIn));
  const interested = new Set(ids(req.user?.interestedIn));

  const companions = await Companion.find(await companionVisibilityFilter(req.user))
    .select("_id user firstName photos area city updatedAt")
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();

  const visible = companions
    .filter((c) => !companionKeys(c).some((k) => notInterested.has(k)))
    .sort((a, b) => {
      const ai = companionKeys(a).some((k) => interested.has(k)) ? 0 : 1;
      const bi = companionKeys(b).some((k) => interested.has(k)) ? 0 : 1;
      return ai - bi;
    });

  // one post per photo/video, interleaved so a single profile doesn't fill a screen
  const queues = visible.map((c) => (c.photos || []).map((url, idx) => ({ c, url, idx })));
  const flat = [];
  for (let round = 0; queues.some((q) => q.length > round); round += 1) {
    queues.forEach((q) => q[round] && flat.push(q[round]));
  }

  const slice = flat.slice((page - 1) * limit, page * limit);
  const interactions = slice.length
    ? await PhotoInteraction.find({
        companion: { $in: [...new Set(slice.map((p) => p.c._id))] }
      })
        .select("companion photoUrl likes comments")
        .lean()
    : [];
  const stats = new Map(
    interactions.map((i) => [`${i.companion}::${i.photoUrl}`, { likes: (i.likes || []).length, comments: (i.comments || []).length }])
  );

  const posts = slice.map(({ c, url, idx }) => {
    const s = stats.get(`${c._id}::${url}`) || { likes: 0, comments: 0 };
    return {
      id: `${c._id}:${idx}`,
      companionId: String(c._id),
      ownerId: c.user ? String(c.user) : String(c._id),
      index: idx,
      url,
      isVideo: isVideo(url),
      name: c.firstName,
      avatar: firstPhoto(c.photos),
      area: c.area || c.city || "",
      likesCount: s.likes,
      commentsCount: s.comments,
      interested: companionKeys(c).some((k) => interested.has(k))
    };
  });

  return ApiResponse.ok(
    res,
    { posts, hasMore: flat.length > page * limit },
    "Explore posts.",
    { page }
  );
});

/** -------------------------------------------------------------------
 * GET /api/v1/social/prefs
 * The signed-in member's block / interest lists (ids only).
 * ------------------------------------------------------------------ */
const getPrefs = asyncHandler(async (req, res) =>
  ApiResponse.ok(
    res,
    {
      blocked: ids(req.user.blockedUsers),
      interested: ids(req.user.interestedIn),
      notInterested: ids(req.user.notInterestedIn)
    },
    "Preferences."
  )
);

/** -------------------------------------------------------------------
 * POST /api/v1/social/interest/:targetId   { value: "interested" | "not_interested" | "none" }
 * ------------------------------------------------------------------ */
const setInterest = asyncHandler(async (req, res) => {
  const { value } = req.body || {};
  if (!["interested", "not_interested", "none"].includes(value)) {
    throw ApiError.badRequest("value must be interested, not_interested or none.");
  }
  const target = await resolveTarget(req.params.targetId);
  if (!target) throw ApiError.notFound("Profile not found.");
  assertNotSelf(req, target);

  const keys = [target.id, target.userId, target.companionId].filter(Boolean);
  const pull = { interestedIn: { $in: keys }, notInterestedIn: { $in: keys } };
  await User.updateOne({ _id: req.user._id }, { $pull: pull });
  if (value !== "none") {
    const field = value === "interested" ? "interestedIn" : "notInterestedIn";
    await User.updateOne({ _id: req.user._id }, { $addToSet: { [field]: target.id } });
  }

  return ApiResponse.ok(
    res,
    { targetId: target.id, interest: value },
    value === "interested"
      ? "You'll see more from this profile."
      : value === "not_interested"
      ? "You won't see this profile's posts in Explore."
      : "Preference cleared."
  );
});

/** -------------------------------------------------------------------
 * POST /api/v1/social/block/:targetId      → block
 * DELETE /api/v1/social/block/:targetId    → unblock
 * ------------------------------------------------------------------ */
const blockProfile = asyncHandler(async (req, res) => {
  const target = await resolveTarget(req.params.targetId);
  if (!target) throw ApiError.notFound("Profile not found.");
  assertNotSelf(req, target);

  const keys = [target.id, target.userId, target.companionId].filter(Boolean);
  await User.updateOne(
    { _id: req.user._id },
    {
      $addToSet: { blockedUsers: target.id },
      $pull: { interestedIn: { $in: keys }, notInterestedIn: { $in: keys } }
    }
  );
  // blocking also ends any connect or pending request between the two
  if (target.userId) await removeBetween(req.user._id, target.userId);
  return ApiResponse.ok(res, { targetId: target.id, blocked: true }, "Blocked. They can't find you, see your stories or message you.");
});

const unblockProfile = asyncHandler(async (req, res) => {
  const target = await resolveTarget(req.params.targetId);
  const raw = String(req.params.targetId);
  const keys = target ? [target.id, target.userId, target.companionId].filter(Boolean) : [raw];
  await User.updateOne({ _id: req.user._id }, { $pull: { blockedUsers: { $in: keys } } });
  return ApiResponse.ok(res, { targetId: target?.id || raw, blocked: false }, "Unblocked.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/social/blocked
 * ------------------------------------------------------------------ */
const getBlocked = asyncHandler(async (req, res) => {
  const blockedIds = ids(req.user.blockedUsers);
  const [users, companions] = await Promise.all([
    User.find({ _id: { $in: blockedIds } }).select("_id username firstName lastName photos").lean(),
    Companion.find({ _id: { $in: blockedIds } }).select("_id firstName lastName photos").lean()
  ]);
  const people = [
    ...users.map((u) => ({
      id: String(u._id),
      username: u.username || "",
      name: `${u.firstName || ""} ${u.lastName || ""}`.trim() || "Member",
      photo: firstPhoto(u.photos)
    })),
    ...companions.map((c) => ({
      id: String(c._id),
      username: "",
      name: `${c.firstName || ""} ${c.lastName || ""}`.trim(),
      photo: firstPhoto(c.photos)
    }))
  ];
  return ApiResponse.ok(res, { people }, "Blocked accounts.");
});


/** -------------------------------------------------------------------
 * GET /api/v1/social/profile/:targetId
 * Public card for any member (name, @username, photo, city, bio).
 * Companions also have their full page at /companions/:id.
 * ------------------------------------------------------------------ */
const getPublicProfile = asyncHandler(async (req, res) => {
  const target = await resolveTarget(req.params.targetId);
  if (!target) throw ApiError.notFound("Profile not found.");
  if (req.user && (await isBlockedBetween(req.user, [target.userId, target.companionId].filter(Boolean)))) {
    throw ApiError.notFound("Profile not found.");
  }
  const user = target.userId
    ? await User.findById(target.userId).select("_id username firstName lastName photos city bio").lean()
    : null;
  const src = user || target.doc;
  return ApiResponse.ok(
    res,
    {
      profile: {
        id: target.id,
        userId: target.userId,
        companionId: target.companionId,
        username: user?.username || "",
        name: `${src.firstName || ""} ${src.lastName || ""}`.trim() || "Member",
        photo: firstPhoto(src.photos),
        city: user?.city || "",
        bio: user?.bio || "",
        isMe: Boolean(req.user && String(req.user._id) === target.userId)
      }
    },
    "Profile."
  );
});

module.exports = {
  getPublicProfile,
  searchPeople,
  getExplore,
  getPrefs,
  setInterest,
  blockProfile,
  unblockProfile,
  getBlocked
};
