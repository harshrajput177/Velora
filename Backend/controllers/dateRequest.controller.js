const DateRequest = require("../models/DateRequest");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { DATE_REQUEST_STATUS } = require("../config/constants");

/** -------------------------------------------------------------------
 * POST /api/v1/dates
 * Protected: CLIENT. Send a date request to a companion.
 * ------------------------------------------------------------------ */
const createDateRequest = asyncHandler(async (req, res) => {
  const { companionId, date, time, location, message } = req.body;

  const isObjectId = /^[a-f\d]{24}$/i.test(companionId);
  const companion = isObjectId
    ? await Companion.findById(companionId)
    : await Companion.findOne({ customId: companionId });

  if (!companion) throw ApiError.notFound("Companion not found.");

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

  return ApiResponse.created(res, { dateRequest }, "Date request sent! The companion will respond shortly.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/dates/my
 * Protected: CLIENT. All date requests sent by user.
 * ------------------------------------------------------------------ */
const getMyDateRequests = asyncHandler(async (req, res) => {
  const requests = await DateRequest.find({ sender: req.user._id })
    .sort({ createdAt: -1 })
    .populate("companion", "firstName photos area rating hourlyRate")
    .lean();

  return ApiResponse.ok(res, { requests }, "Date requests fetched.");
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

  return ApiResponse.ok(
    res,
    { dateRequest },
    `Date request ${status === "ACCEPTED" ? "accepted" : "declined"}.`
  );
});

module.exports = { createDateRequest, getMyDateRequests, respondToDateRequest };
