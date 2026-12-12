// Throw from controllers/services to send a specific status + message.
// e.g. throw new ApiError(404, 'Invitation not found')
export default class ApiError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    if (details) this.details = details
  }
}
