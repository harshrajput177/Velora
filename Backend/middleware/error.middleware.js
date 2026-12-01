const ApiError = require("../utils/ApiError");
const logger = require("../utils/logger");

/**
 * Global Error Handler Middleware
 * Catches all errors passed via next(err) or thrown inside asyncHandler.
 * Returns a clean, uniform JSON error envelope to the client.
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;
  error.statusCode = err.statusCode || 500;

  // --- Mongoose: CastError (bad ObjectId) ---
  if (err.name === "CastError") {
    error = ApiError.notFound(`Resource not found. Invalid ID format: ${err.value}`);
  }

  // --- Mongoose: Duplicate key (E11000) ---
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {}).join(", ");
    error = ApiError.conflict(`An account with this ${field} already exists.`);
  }

  // --- Mongoose: Validation error ---
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    error = ApiError.unprocessable("Validation failed.", messages);
  }

  // --- JWT errors ---
  if (err.name === "JsonWebTokenError") {
    error = ApiError.unauthorized("Invalid token.");
  }
  if (err.name === "TokenExpiredError") {
    error = ApiError.unauthorized("Token has expired. Please log in again.");
  }

  // Log server errors (5xx) with full stack in development
  if (error.statusCode >= 500) {
    logger.error(`[${req.method}] ${req.originalUrl} → ${error.statusCode} ${error.message}`);
    if (process.env.NODE_ENV !== "production") {
      logger.error(err.stack);
    }
  }

  res.status(error.statusCode).json({
    success: false,
    statusCode: error.statusCode,
    message: error.message || "Internal Server Error",
    errors: error.errors || [],
    ...(process.env.NODE_ENV !== "production" && { stack: err.stack })
  });
};

module.exports = errorHandler;
