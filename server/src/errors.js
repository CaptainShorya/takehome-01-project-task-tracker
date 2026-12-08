import { ERROR_CODES, ZodError } from '@tt/shared';

/**
 * An error the client is meant to see. Throw it anywhere in a route or service; errorHandler
 * turns it into  { "error": { "code", "message", "details" } }  with the given HTTP status.
 */
export class AppError extends Error {
  /**
   * @param {number} status   HTTP status code
   * @param {string} code     one of ERROR_CODES
   * @param {string} message  human-readable, shown to the user
   * @param {unknown} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const unauthenticated = (message = 'Please sign in.') =>
  new AppError(401, ERROR_CODES.UNAUTHENTICATED, message);

export const forbidden = (message = 'You do not have permission to do that.') =>
  new AppError(403, ERROR_CODES.FORBIDDEN, message);

export const notFound = (message = 'Not found.') => new AppError(404, ERROR_CODES.NOT_FOUND, message);

/** Express error-handling middleware. Must be registered last. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: ERROR_CODES.VALIDATION_FAILED,
        message: 'Some fields are invalid.',
        details: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    });
  }

  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.details !== undefined && { details: err.details }) },
    });
  }

  // Errors raised by express.json() for a malformed or oversized body.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: ERROR_CODES.VALIDATION_FAILED, message: 'Request body is not valid JSON.' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: ERROR_CODES.VALIDATION_FAILED, message: 'Request body is too large.' } });
  }

  // Anything else is a bug: log the details on the server, tell the client nothing specific.
  console.error(JSON.stringify({ level: 'error', reqId: req.id, message: err.message, stack: err.stack }));
  return res.status(500).json({ error: { code: ERROR_CODES.INTERNAL, message: 'Something went wrong. Please try again.' } });
}
