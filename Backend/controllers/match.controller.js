const Match = require("../models/Match");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { emitEvent } = require("../socket");
const { resolveCompanionById } = require("../utils/resolveCompanion");

const resolveCompanion = (companionId) => resolveCompanionById(companionId);

/**
 * GET /api/v1/matches
 * Protected. Get current user's liked/matched companions.
 */
const getMatches = asyncHandler(async (req, res) => {
  const matches = await Match.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .populate("companion")
    .lean();

  return ApiResponse.ok(res, { matches }, "Matches fetched.");
});

/**
 * POST /api/v1/matches
 * Protected. Like / match with a companion.
 */
const createMatch = asyncHandler(async (req, res) => {
  const { companionId } = req.body;
  if (!companionId) throw ApiError.badRequest("companionId is required.");

  const companion = await resolveCompanion(companionId);
  if (!companion) throw ApiError.notFound("Companion not found.");
  if (companion.user && companion.user.toString() === req.user._id.toString()) {
    throw ApiError.badRequest("You cannot match with your own profile.");
  }

  let match = await Match.findOne({
    user: req.user._id,
    companion: companion._id
  });

  if (!match) {
    match = await Match.create({
      user: req.user._id,
      companion: companion._id
    });
  }

  await match.populate("companion");
  emitEvent("match:created", match, `user:${req.user._id}`);

  return ApiResponse.created(res, { match }, `Matched with ${companion.firstName}!`);
});

/**
 * DELETE /api/v1/matches/:companionId
 */
const deleteMatch = asyncHandler(async (req, res) => {
  const companion = await resolveCompanion(req.params.companionId);
  if (!companion) throw ApiError.notFound("Companion not found.");

  await Match.findOneAndDelete({
    user: req.user._id,
    companion: companion._id
  });

  return ApiResponse.ok(res, null, "Match removed.");
});

module.exports = { getMatches, createMatch, deleteMatch };
