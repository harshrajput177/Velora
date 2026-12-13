const rateLimit = require("express-rate-limit");

/**
 * General API Rate Limiter — 200 req / 15 min per IP
 */
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "Too many requests from this IP. Please try again after 15 minutes."
  }
});

/**
 * Auth Rate Limiter — 20 req / 15 min per IP (login / register brute-force protection)
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "Too many authentication attempts. Please wait 15 minutes before trying again."
  }
});

/**
 * Booking Rate Limiter — 30 req / 15 min per IP
 */
const bookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "Too many booking requests. Please slow down."
  }
});

/**
 * Story Message Rate Limiter — 30 req / 15 min per IP
 */
const storyReplyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "You're sending story messages too fast. Please wait a few minutes."
  }
});

module.exports = { generalLimiter, authLimiter, bookingLimiter, storyReplyLimiter };
