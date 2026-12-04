const Verification = require("../models/Verification");
const User = require("../models/User");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { KYC_STATUS } = require("../config/constants");
const { ensureCloudinaryUrl } = require("../services/cloudinaryService");

/** -------------------------------------------------------------------
 * POST /api/v1/kyc/submit
 * Protected. Submit KYC for the authenticated user.
 * ------------------------------------------------------------------ */
const submitKyc = asyncHandler(async (req, res) => {
  const { fullName, dob, documentType, documentNumber, frontImage, backImage, selfieImage } = req.body;

  const existing = await Verification.findOne({ user: req.user._id });
  if (existing && existing.status === KYC_STATUS.VERIFIED) {
    throw ApiError.conflict("Your identity is already verified.");
  }
  if (existing && existing.status === KYC_STATUS.PENDING) {
    throw ApiError.conflict("Your KYC submission is already under review. We will notify you within 24–48 hours.");
  }

  const [cloudFront, cloudBack, cloudSelfie] = await Promise.all([
    ensureCloudinaryUrl(frontImage, "kyc"),
    backImage ? ensureCloudinaryUrl(backImage, "kyc") : "",
    selfieImage ? ensureCloudinaryUrl(selfieImage, "kyc") : ""
  ]);

  // Upsert: if previously rejected, allow resubmission
  const verification = await Verification.findOneAndUpdate(
    { user: req.user._id },
    {
      fullName: fullName.trim(),
      dob,
      documentType,
      documentNumber: documentNumber.trim(),
      frontImage: cloudFront,
      backImage: cloudBack || "",
      selfieImage: cloudSelfie || "",
      status: KYC_STATUS.PENDING,
      adminNotes: ""
    },
    { upsert: true, new: true, runValidators: true }
  );

  // Update user's kycStatus
  await User.findByIdAndUpdate(req.user._id, { kycStatus: KYC_STATUS.PENDING });

  return ApiResponse.created(res, { verification }, "KYC documents submitted successfully. Verification typically takes 24–48 hours.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/kyc/my-status
 * Protected. Check own KYC status.
 * ------------------------------------------------------------------ */
const getMyKycStatus = asyncHandler(async (req, res) => {
  const verification = await Verification.findOne({ user: req.user._id })
    .select("-frontImage -backImage -selfieImage")
    .lean();

  return ApiResponse.ok(res, {
    kycStatus: req.user.kycStatus,
    verification: verification || null
  }, "KYC status fetched.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/kyc/all   (ADMIN)
 * Protected: ADMIN. List all KYC submissions with optional status filter.
 * ------------------------------------------------------------------ */
const getAllKyc = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const filter = status ? { status } : {};
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const [verifications, total] = await Promise.all([
    Verification.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate("user", "email role")
      .lean(),
    Verification.countDocuments(filter)
  ]);

  return ApiResponse.ok(
    res,
    { verifications },
    "KYC submissions fetched.",
    { total, page: pageNum, totalPages: Math.ceil(total / limitNum) }
  );
});

/** -------------------------------------------------------------------
 * PATCH /api/v1/kyc/:id/review   (ADMIN)
 * Protected: ADMIN. Approve or reject a KYC submission.
 * ------------------------------------------------------------------ */
const reviewKyc = asyncHandler(async (req, res) => {
  const { status, adminNotes } = req.body;
  if (!status || ![KYC_STATUS.VERIFIED, KYC_STATUS.REJECTED].includes(status)) {
    throw ApiError.badRequest("Status must be VERIFIED or REJECTED.");
  }

  const verification = await Verification.findById(req.params.id).populate("user");
  if (!verification) throw ApiError.notFound("KYC submission not found.");

  verification.status = status;
  verification.adminNotes = adminNotes || "";
  if (status === KYC_STATUS.VERIFIED) verification.verifiedAt = new Date();
  await verification.save();

  // Update the User record
  await User.findByIdAndUpdate(verification.user._id, {
    kycStatus: status,
    identityVerified: status === KYC_STATUS.VERIFIED
  });

  return ApiResponse.ok(res, { verification }, `KYC ${status === KYC_STATUS.VERIFIED ? "approved" : "rejected"} successfully.`);
});

module.exports = { submitKyc, getMyKycStatus, getAllKyc, reviewKyc };
