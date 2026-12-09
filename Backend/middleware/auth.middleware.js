const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Wallet = require("../models/Wallet");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { ROLES } = require("../config/constants");

/**
 * Protect route — verifies JWT from Authorization header or cookie.
 */
const protect = asyncHandler(async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer ")
  ) {
    token = req.headers.authorization.split(" ")[1];
  } else if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }

  if (!token) {
    throw ApiError.unauthorized("No authentication token provided. Please log in.");
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "velora_jwt_secret_dev_key_2026_super_secure"
    );

    const user = await User.findById(decoded.id).select("-password -refreshToken");

    if (!user) {
      throw ApiError.unauthorized("Token is valid but user no longer exists.");
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      throw ApiError.unauthorized("Your session has expired. Please log in again.");
    }
    if (err.name === "JsonWebTokenError") {
      throw ApiError.unauthorized("Invalid authentication token.");
    }
    throw err;
  }
});

/**
 * Optional auth — sets req.user if valid token present, but doesn't block.
 */
const optionalAuth = asyncHandler(async (req, res, next) => {
  let token;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer ")
  ) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (token) {
    try {
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || "velora_jwt_secret_dev_key_2026_super_secure"
      );
      const user = await User.findById(decoded.id).select("-password -refreshToken");
      req.user = user || null;
    } catch {
      req.user = null;
    }
  }
  next();
});

/**
 * Role-based access control. Pass one or more allowed roles.
 * Usage: authorize("ADMIN") or authorize("CLIENT","COMPANION")
 */
const authorize = (...roles) =>
  asyncHandler(async (req, res, next) => {
    if (!req.user) {
      throw ApiError.unauthorized("Authentication required.");
    }
    if (!roles.includes(req.user.role)) {
      throw ApiError.forbidden(
        `Access denied. This resource requires one of the following roles: ${roles.join(", ")}.`
      );
    }
    next();
  });

const isAdmin = authorize(ROLES.ADMIN);
const isClient = authorize(ROLES.CLIENT, ROLES.ADMIN);
const isCompanion = authorize(ROLES.COMPANION, ROLES.ADMIN);

/**
 * Premium gate — requires an active, non-expired subscription.
 * Must be used after `protect` so req.user is available.
 * Admins bypass the check.
 */
const requirePremium = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    throw ApiError.unauthorized("Authentication required.");
  }
  if (req.user.role === ROLES.ADMIN) {
    req.isPremium = true;
    return next();
  }

  const wallet = await Wallet.findOne({ user: req.user._id }).lean();
  const sub = wallet?.subscription;

  if (
    sub &&
    sub.active === true &&
    sub.expiresAt &&
    new Date(sub.expiresAt) > new Date()
  ) {
    req.isPremium = true;
    return next();
  }

  throw ApiError.forbidden(
    "Premium membership required. Please upgrade your plan to access this feature."
  );
});

module.exports = { protect, optionalAuth, authorize, isAdmin, isClient, isCompanion, requirePremium };
