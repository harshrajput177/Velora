const User = require("../models/User");
const Wallet = require("../models/Wallet");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const logger = require("../utils/logger");

/** -------------------------------------------------------------------
 * Helper: generate token pair and set secure HttpOnly cookies
 * ------------------------------------------------------------------ */
const issueTokens = async (user, res) => {
  const accessToken = user.generateAccessToken();
  const refreshToken = user.generateRefreshToken();

  // persist refresh token hash
  user.refreshToken = refreshToken;
  await user.save({ validateBeforeSave: false });

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "Lax"
  };

  res.cookie("accessToken", accessToken, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });
  res.cookie("refreshToken", refreshToken, {
    ...cookieOptions,
    maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
  });

  return { accessToken, refreshToken };
};

/** -------------------------------------------------------------------
 * POST /api/v1/auth/register
 * Public. Creates a new user + wallet.
 * ------------------------------------------------------------------ */
const register = asyncHandler(async (req, res) => {
  const { email, password, role = "CLIENT" } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw ApiError.conflict("An account with this email already exists.");
  }

  const user = await User.create({ email, password, role });

  // Create wallet for this user
  await Wallet.create({ user: user._id });

  const { accessToken, refreshToken } = await issueTokens(user, res);

  logger.success(`New user registered: ${email} [${role}]`);

  return ApiResponse.created(res, {
    user: {
      id: user._id,
      email: user.email,
      role: user.role,
      identityVerified: user.identityVerified,
      kycStatus: user.kycStatus,
      createdAt: user.createdAt
    },
    accessToken,
    refreshToken
  }, "Account created successfully. Welcome to Velora!");
});

/** -------------------------------------------------------------------
 * POST /api/v1/auth/login
 * Public. Authenticates user, returns tokens.
 * ------------------------------------------------------------------ */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select("+password");
  if (!user) {
    throw ApiError.unauthorized("Invalid email or password.");
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw ApiError.unauthorized("Invalid email or password.");
  }

  const { accessToken, refreshToken } = await issueTokens(user, res);

  logger.info(`User logged in: ${email} [${user.role}]`);

  return ApiResponse.ok(res, {
    user: {
      id: user._id,
      email: user.email,
      role: user.role,
      identityVerified: user.identityVerified,
      kycStatus: user.kycStatus,
      createdAt: user.createdAt
    },
    accessToken,
    refreshToken
  }, "Login successful. Welcome back!");
});

/** -------------------------------------------------------------------
 * POST /api/v1/auth/logout
 * Protected. Clears tokens.
 * ------------------------------------------------------------------ */
const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { refreshToken: undefined });

  res.clearCookie("accessToken");
  res.clearCookie("refreshToken");

  return ApiResponse.ok(res, null, "Logged out successfully.");
});

/** -------------------------------------------------------------------
 * POST /api/v1/auth/refresh-token
 * Public. Rotates access token using refresh token from body/cookie.
 * ------------------------------------------------------------------ */
const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken =
    req.cookies.refreshToken || req.body.refreshToken;

  if (!incomingRefreshToken) {
    throw ApiError.unauthorized("No refresh token provided.");
  }

  const jwt = require("jsonwebtoken");
  let decoded;
  try {
    decoded = jwt.verify(
      incomingRefreshToken,
      process.env.JWT_REFRESH_SECRET || "velora_refresh_secret_key_2026"
    );
  } catch {
    throw ApiError.unauthorized("Refresh token is invalid or expired.");
  }

  const user = await User.findById(decoded.id).select("+refreshToken");
  if (!user || user.refreshToken !== incomingRefreshToken) {
    throw ApiError.unauthorized("Refresh token has been revoked. Please log in again.");
  }

  const { accessToken, refreshToken: newRefreshToken } = await issueTokens(user, res);

  return ApiResponse.ok(res, { accessToken, refreshToken: newRefreshToken }, "Token refreshed successfully.");
});

/** -------------------------------------------------------------------
 * GET /api/v1/auth/me
 * Protected. Returns the authenticated user's profile.
 * ------------------------------------------------------------------ */
const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).lean();
  return ApiResponse.ok(res, { user }, "User profile fetched.");
});

/** -------------------------------------------------------------------
 * PATCH /api/v1/auth/change-password
 * Protected.
 * ------------------------------------------------------------------ */
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    throw ApiError.badRequest("Both currentPassword and newPassword are required.");
  }
  if (newPassword.length < 6) {
    throw ApiError.badRequest("New password must be at least 6 characters.");
  }

  const user = await User.findById(req.user._id).select("+password");
  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw ApiError.badRequest("Current password is incorrect.");
  }

  user.password = newPassword;
  await user.save();

  return ApiResponse.ok(res, null, "Password changed successfully.");
});

module.exports = { register, login, logout, refreshAccessToken, getMe, changePassword };
