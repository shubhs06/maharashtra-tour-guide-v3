// Operational error with an HTTP status code. Thrown from routes/middleware
// and turned into a JSON response by middleware/error.js.
class ApiError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

module.exports = ApiError;
