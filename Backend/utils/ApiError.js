/**
 * Custom ApiError Class
 * Standardizes operational and domain errors across the Velora architecture.
 */
class ApiError extends Error {
  constructor(statusCode, message = "Something went wrong", errors = [], stack = "") {
    super(message);
    this.statusCode = statusCode;
    this.data = null;
    this.message = message;
    this.success = false;
    this.errors = errors;
    this.isOperational = true;

    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  static badRequest(message, errors = []) {
    return new ApiError(400, message, errors);
  }

  static unauthorized(message = "Unauthorized access. Authentication token missing or invalid.") {
    return new ApiError(401, message);
  }

  static forbidden(message = "Forbidden. You do not have permission to perform this action.") {
    return new ApiError(403, message);
  }

  static notFound(message = "Resource not found.") {
    return new ApiError(404, message);
  }

  static conflict(message = "Resource conflict already exists.") {
    return new ApiError(409, message);
  }

  static unprocessable(message = "Unprocessable entity. Validation failed.", errors = []) {
    return new ApiError(422, message, errors);
  }

  static internal(message = "Internal server error.") {
    return new ApiError(500, message);
  }
}

module.exports = ApiError;
