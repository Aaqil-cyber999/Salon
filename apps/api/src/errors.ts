import type { ApiErrorCode } from "@barberbook/shared";

export type ErrorStatus =
  | 400
  | 401
  | 403
  | 404
  | 409
  | 422
  | 429
  | 500
  | 502;

export class ApiError extends Error {
  readonly status: ErrorStatus;
  readonly code: ApiErrorCode;
  readonly details?: unknown;

  constructor(
    status: ErrorStatus,
    code: ApiErrorCode,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function unauthorized(message = "Sign in to continue."): ApiError {
  return new ApiError(401, "unauthorized", message);
}

export function forbidden(message = "You do not have access to this."): ApiError {
  return new ApiError(403, "forbidden", message);
}

/** Also used for cross-tenant access, so existence is never leaked. */
export function notFound(message = "Not found."): ApiError {
  return new ApiError(404, "not_found", message);
}

export function validationError(
  message = "Check the highlighted fields.",
  details?: unknown,
): ApiError {
  return new ApiError(422, "validation_error", message, details);
}

export function conflict(
  code: ApiErrorCode,
  message: string,
  details?: unknown,
): ApiError {
  return new ApiError(409, code, message, details);
}
