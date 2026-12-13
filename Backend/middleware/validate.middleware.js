const ApiError = require("../utils/ApiError");

/**
 * Request body / param / query validation middleware.
 * Uses plain JS checks — lightweight & zero extra dependencies.
 *
 * Usage:
 *   const { validate, validators } = require("../middleware/validate.middleware");
 *   router.post("/register", validate(validators.register), authController.register);
 */

/**
 * Middleware factory — takes a validation fn and returns Express middleware.
 */
const validate = (validatorFn) => (req, res, next) => {
  const errors = validatorFn(req);
  if (errors && errors.length > 0) {
    throw ApiError.unprocessable("Validation failed. Please fix the errors and try again.", errors);
  }
  next();
};

/**
 * Collection of validator functions for each domain.
 */
const validators = {
  /**
   * Auth
   */
  register: (req) => {
    const { email, username, password, role } = req.body;
    const errs = [];
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) errs.push("Valid email is required.");
    if (username !== undefined && String(username).trim() !== "") {
      const cleanU = String(username).replace(/^@/, "").trim().toLowerCase();
      if (!/^[a-z0-9._]{3,30}$/.test(cleanU)) {
        errs.push("Username must be 3-30 characters (letters, numbers, . or _).");
      }
    }
    if (!password || password.length < 6) errs.push("Password must be at least 6 characters.");
    if (role && !["CLIENT", "COMPANION"].includes(role)) errs.push("Role must be CLIENT or COMPANION.");
    return errs;
  },

  login: (req) => {
    const { email, identifier, username, password } = req.body;
    const loginKey = identifier || email || username;
    const errs = [];
    if (!loginKey || !String(loginKey).trim()) errs.push("Email or username is required.");
    if (!password) errs.push("Password is required.");
    return errs;
  },

  /**
   * Companion
   */
  createCompanion: (req) => {
    const { firstName, age, gender, area, bio, hourlyRate } = req.body;
    const errs = [];
    if (!firstName || firstName.trim().length < 2) errs.push("First name must be at least 2 characters.");
    if (!age || isNaN(age) || age < 18) errs.push("Age must be a number and at least 18.");
    if (!gender || !["FEMALE", "MALE", "OTHER"].includes(gender)) errs.push("Gender must be FEMALE, MALE, or OTHER.");
    if (!area || area.trim().length < 2) errs.push("Area/location is required.");
    if (!bio || bio.trim().length < 20) errs.push("Bio must be at least 20 characters.");
    if (!hourlyRate || isNaN(hourlyRate) || hourlyRate < 100) errs.push("Hourly rate must be a number and at least ₹100.");
    return errs;
  },

  /**
   * Booking
   */
  createBooking: (req) => {
    const { companionId, date, time, durationHours, activityName, venue, totalAmount } = req.body;
    const errs = [];
    if (!companionId) errs.push("Companion ID is required.");
    if (!date) errs.push("Booking date is required.");
    if (!time) errs.push("Booking time is required.");
    if (!durationHours || isNaN(durationHours) || durationHours < 1) errs.push("Duration must be at least 1 hour.");
    if (!activityName) errs.push("Activity name is required.");
    if (!venue) errs.push("Meeting venue is required.");
    if (!totalAmount || isNaN(totalAmount) || totalAmount <= 0) errs.push("Total amount must be a positive number.");
    return errs;
  },

  /**
   * Review
   */
  createReview: (req) => {
    const { rating, comment } = req.body;
    const errs = [];
    if (!rating || isNaN(rating) || rating < 1 || rating > 5) errs.push("Rating must be between 1 and 5.");
    if (!comment || comment.trim().length < 4) errs.push("Review comment must be at least 4 characters.");
    return errs;
  },

  /**
   * Message
   */
  sendMessage: (req) => {
    const { text, mediaUrl, attachments } = req.body;
    const errs = [];
    const hasMedia = Boolean(mediaUrl) || (Array.isArray(attachments) && attachments.length > 0);
    if ((!text || text.trim().length === 0) && !hasMedia) {
      errs.push("Message text or media attachment is required.");
    }
    if (text && text.trim().length > 2000) errs.push("Message cannot exceed 2000 characters.");
    return errs;
  },

  /**
   * KYC Verification
   */
  submitKyc: (req) => {
    const { fullName, dob, documentType, documentNumber, frontImage } = req.body;
    const errs = [];
    if (!fullName || fullName.trim().length < 3) errs.push("Full name is required.");
    if (!dob) errs.push("Date of birth is required.");
    if (!documentType || !["AADHAAR", "PAN", "PASSPORT", "VOTER_ID"].includes(documentType)) errs.push("Valid document type is required.");
    if (!documentNumber || documentNumber.trim().length < 4) errs.push("Document number is required.");
    if (!frontImage) errs.push("Front side image of document is required.");
    return errs;
  },

  /**
   * Date Request
   */
  createDateRequest: (req) => {
    const { companionId, date, time, location } = req.body;
    const errs = [];
    if (!companionId) errs.push("Companion ID is required.");
    if (!date) errs.push("Date is required.");
    if (!time) errs.push("Time is required.");
    if (!location) errs.push("Location is required.");
    return errs;
  }
};

module.exports = { validate, validators };
