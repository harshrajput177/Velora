const User = require("../models/User");
const Wallet = require("../models/Wallet");
const Companion = require("../models/Companion");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const logger = require("../utils/logger");
const { ensureCloudinaryUrl } = require("../services/cloudinaryService");
const { emitEvent } = require("../socket");
const { buildCompanionFromUser } = require("../utils/resolveCompanion");

const normalizeUsername = (raw) =>
  String(raw || "")
    .replace(/^@/, "")
    .trim()
    .toLowerCase();

const generateUniqueUsername = async (seed) => {
  const base =
    normalizeUsername(seed)
      .replace(/[^a-z0-9._]/g, "")
      .slice(0, 20) || "velora_user";
  let candidate = base.length >= 3 ? base : `${base}123`;
  let exists = await User.findOne({ username: candidate }).select("_id").lean();
  let counter = 1;
  while (exists) {
    candidate = `${base.slice(0, 22)}${Math.floor(100 + Math.random() * 900) + counter}`;
    exists = await User.findOne({ username: candidate }).select("_id").lean();
    counter++;
  }
  return candidate;
};

const buildProfileFromUser = (user) => ({
  userId: user._id,
  username: user.username || "",
  firstName: user.firstName || "Member",
  lastName: user.lastName || "",
  phone: user.phone || "",
  age: user.age || 24,
  dob: user.dob || "",
  gender: user.gender || "FEMALE",
  state: user.state || "",
  city: user.city || "Delhi NCR",
  area: user.area || "Connaught Place",
  bio: user.bio || "",
  occupation: user.occupation || "Professional",
  hourlyRate: user.hourlyRate || 0,
  availableNow: user.availableNow ?? true,
  interests: user.interests?.length ? user.interests : [],
  photos: user.photos?.length ? user.photos : []
});

const formatUser = (user) => ({
  id: user._id,
  email: user.email,
  username: user.username || "",
  role: user.role,
  identityVerified: user.identityVerified,
  kycStatus: user.kycStatus,
  createdAt: user.createdAt
});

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
  const {
    email,
    username,
    password,
    role = "CLIENT",
    firstName,
    lastName,
    phone,
    age,
    dob,
    gender,
    state,
    city,
    area,
    bio,
    occupation,
    hourlyRate,
    interests,
    photos,
    isAdultConfirmed = true
  } = req.body;

  const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
  if (existingUser) {
    throw ApiError.conflict("An account with this email already exists.");
  }

  let finalUsername = "";
  if (username && String(username).trim()) {
    finalUsername = normalizeUsername(username);
    const existingUsername = await User.findOne({ username: finalUsername }).select("_id").lean();
    if (existingUsername) {
      throw ApiError.conflict("This username is already taken. Please choose another.");
    }
  } else {
    const emailPrefix = email.split("@")[0];
    finalUsername = await generateUniqueUsername(firstName || emailPrefix);
  }

  // Only the photo the person uploads. No photo means no picture (the app shows initials).
  let resolvedPhotos = Array.isArray(photos) && photos.length > 0
    ? (await Promise.all(photos.map((p) => ensureCloudinaryUrl(p, "profiles")))).filter(Boolean)
    : [];

  const user = await User.create({
    email: email.toLowerCase().trim(),
    username: finalUsername,
    password,
    role,
    firstName: firstName?.trim() || "Member",
    lastName: lastName?.trim() || "",
    phone: phone?.trim() || "",
    age: age ? Number(age) : 24,
    dob: dob || "",
    gender: gender || "FEMALE",
    state: state?.trim() || "",
    city: city?.trim() || "Delhi NCR",
    area: area?.trim() || "Connaught Place",
    bio: bio?.trim() || "",
    occupation: occupation?.trim() || "Professional",
    hourlyRate: hourlyRate ? Number(hourlyRate) : 0,
    interests: Array.isArray(interests) ? interests : [],
    photos: resolvedPhotos,
    isAdultConfirmed: Boolean(isAdultConfirmed)
  });

  // Create wallet for this user
  const wallet = await Wallet.create({ user: user._id, balance: 5000 });

  // Create Companion card only when the user uploaded at least one photo
  // (Companion schema requires at least one photo; listing is created automatically when they add a photo later)
  if (role !== "ADMIN" && resolvedPhotos.length > 0) {
    try {
      const newCompanion = await Companion.create(buildCompanionFromUser(user));
      emitEvent("companion:updated", newCompanion.toObject());
    } catch (compErr) {
      logger.warn(`Skipping companion card on register for ${email}: ${compErr.message}`);
    }
  }

  const { accessToken, refreshToken } = await issueTokens(user, res);

  logger.success(`New user registered in DB: ${email} [${role}]`);

  return ApiResponse.created(res, {
    user: formatUser(user),
    profile: buildProfileFromUser(user),
    wallet: {
      balance: wallet.balance,
      escrowLocked: wallet.escrowLocked,
      currency: wallet.currency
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
  const { email, identifier, username, password } = req.body;
  const rawLogin = String(identifier || email || username || "").trim().toLowerCase();
  const cleanLogin = rawLogin.startsWith("@") ? rawLogin.slice(1) : rawLogin;
  const isEmail = /^\S+@\S+\.\S+$/.test(cleanLogin);

  const user = await User.findOne(
    isEmail ? { email: cleanLogin } : { username: cleanLogin }
  ).select("+password");
  if (!user) {
    throw ApiError.unauthorized("Invalid username/email or password.");
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw ApiError.unauthorized("Invalid username/email or password.");
  }

  const wallet = await Wallet.findOne({ user: user._id }).lean() || {
    balance: 5000,
    escrowLocked: 0,
    currency: "INR"
  };

  const { accessToken, refreshToken } = await issueTokens(user, res);

  logger.info(`User logged in: ${email} [${user.role}]`);

  return ApiResponse.ok(res, {
    user: formatUser(user),
    profile: buildProfileFromUser(user),
    wallet: {
      balance: wallet.balance,
      escrowLocked: wallet.escrowLocked,
      currency: wallet.currency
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
  const [user, wallet] = await Promise.all([
    User.findById(req.user._id).lean(),
    Wallet.findOne({ user: req.user._id }).lean()
  ]);
  return ApiResponse.ok(res, {
    user: formatUser(user),
    profile: buildProfileFromUser(user),
    wallet: wallet || { balance: 5000, escrowLocked: 0, currency: "INR" }
  }, "User profile fetched.");
});

/** -------------------------------------------------------------------
 * PATCH /api/v1/auth/me
 * Protected. Updates the authenticated user's profile in MongoDB.
 * ------------------------------------------------------------------ */
const updateMe = asyncHandler(async (req, res) => {
  const allowedFields = [
    "firstName", "lastName", "phone", "age", "dob", "gender",
    "state", "city", "area", "bio", "occupation", "hourlyRate",
    "availableNow", "interests", "photos"
  ];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  if (Array.isArray(updates.photos)) {
    updates.photos = await Promise.all(
      updates.photos.map((p) => ensureCloudinaryUrl(p, "profiles"))
    );
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: updates },
    { new: true, runValidators: true }
  ).lean();

  if (!user) throw ApiError.notFound("User not found.");

  // Sync linked Companion document if present (or create once user has a photo)
  const linkedCompanion = await Companion.findOne({ user: req.user._id });
  if (linkedCompanion) {
    const syncFields = [
      "firstName", "lastName", "age", "gender", "city", "area",
      "bio", "occupation", "hourlyRate", "availableNow", "interests", "photos"
    ];
    syncFields.forEach((f) => {
      if (updates[f] !== undefined) {
        if (f === "hourlyRate" && Number(updates[f]) < 100) return;
        if (f === "photos" && (!Array.isArray(updates[f]) || updates[f].length === 0)) return;
        linkedCompanion[f] = updates[f];
      }
    });
    await linkedCompanion.save();
    emitEvent("companion:updated", linkedCompanion.toObject());
  } else if (user.role !== "ADMIN" && Array.isArray(user.photos) && user.photos.filter(Boolean).length > 0) {
    try {
      const newCompanion = await Companion.create(buildCompanionFromUser(user));
      emitEvent("companion:updated", newCompanion.toObject());
    } catch (compErr) {
      logger.warn(`Could not create companion card in updateMe for ${user._id}: ${compErr.message}`);
    }
  }

  const profile = buildProfileFromUser(user);
  emitEvent("profile:updated", profile, `user:${req.user._id}`);

  return ApiResponse.ok(res, {
    user: formatUser(user),
    profile
  }, "Profile updated in database.");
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

module.exports = { register, login, logout, refreshAccessToken, getMe, updateMe, changePassword };
