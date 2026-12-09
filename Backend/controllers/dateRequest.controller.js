const DateRequest = require("../models/DateRequest");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { DATE_REQUEST_STATUS } = require("../config/constants");
const { emitEvent } = require("../socket");
const { resolveCompanionById } = require("../utils/resolveCompanion");

/** -------------------------------------------------------------------
 * POST /api/v1/dates
 * Protected: CLIENT. Send a date request to a companion.
 * ------------------------------------------------------------------ */
const createDateRequest = asyncHandler(async (req, res) => {
  const { companionId, date, time, location, message } = req.body;

  const companion = await resolveCompanionById(companionId);

  if (!companion) throw ApiError.notFound("Companion not found.");
  if (companion.user && companion.user.toString() === req.user._id.toString()) {
    throw ApiError.badRequest("You cannot send a date request to your own profile.");
  }

  // Prevent duplicate pending request to same companion
  const existing = await DateRequest.findOne({
    sender: req.user._id,
    companion: companion._id,
    status: DATE_REQUEST_STATUS.PENDING
  });
  if (existing) {
    throw ApiError.conflict("You already have a pending date request with this companion.");
  }

  const dateRequest = await DateRequest.create({
    sender: req.user._id,
    companion: companion._id,
    date,
    time,
    location,
    message: message || ""
  });

  await dateRequest.populate("companion", "firstName photos area rating hourlyRate user");
  emitEvent("date:created", dateRequest.toObject(), `user:${req.user._id}`);
  if (companion.user) {
    emitEvent("date:created", dateRequest.toObject(), `user:${companion.user}`);
  }

  return ApiResponse.created(res, { dateRequest }, "Date request sent! The companion will respond shortly.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/dates/my
 * Protected. All date requests sent by user or received as a companion.
 * ------------------------------------------------------------------ */
const getMyDateRequests = asyncHandler(async (req, res) => {
  const myCompanions = await Companion.find({ user: req.user._id }).select("_id").lean();
  const myCompIds = myCompanions.map((c) => c._id);

  const requests = await DateRequest.find({
    $or: [{ sender: req.user._id }, { companion: { $in: myCompIds } }]
  })
    .sort({ createdAt: -1 })
    .populate("companion", "firstName photos area rating hourlyRate")
    .populate("sender", "firstName lastName photos email")
    .lean();

  const formatted = requests.map((r) => ({
    ...r,
    isSender: r.sender?._id?.toString() === req.user._id.toString() || r.sender?.toString() === req.user._id.toString()
  }));

  return ApiResponse.ok(res, { requests: formatted }, "Date requests fetched.");
});

/** -------------------------------------------------------------------
 * PATCH /api/v1/dates/:id/respond
 * Protected: COMPANION or ADMIN. Accept or decline a date request.
 * ------------------------------------------------------------------ */
const respondToDateRequest = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status || ![DATE_REQUEST_STATUS.ACCEPTED, DATE_REQUEST_STATUS.DECLINED].includes(status)) {
    throw ApiError.badRequest("Status must be ACCEPTED or DECLINED.");
  }

  const dateRequest = await DateRequest.findById(req.params.id);
  if (!dateRequest) throw ApiError.notFound("Date request not found.");
  if (dateRequest.status !== DATE_REQUEST_STATUS.PENDING) {
    throw ApiError.badRequest("This date request has already been responded to.");
  }

  dateRequest.status = status;
  await dateRequest.save();
  await dateRequest.populate("companion", "firstName photos area rating hourlyRate");

  emitEvent("date:updated", dateRequest.toObject(), `user:${dateRequest.sender}`);
  emitEvent("date:updated", dateRequest.toObject(), `user:${req.user._id}`);

  return ApiResponse.ok(
    res,
    { dateRequest },
    `Date request ${status === "ACCEPTED" ? "accepted" : "declined"}.`
  );
});

module.exports = { createDateRequest, getMyDateRequests, respondToDateRequest };
