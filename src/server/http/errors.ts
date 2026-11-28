export class HttpError extends Error {
  readonly status: number;
  readonly expose: boolean;

  constructor(status: number, message: string, expose = true) {
    super(message);
    this.status = status;
    this.expose = expose;
  }
}

const allowedMessages = new Set([
  "Unauthorized",
  "Forbidden",
  "Not found",
  "Invalid payload",
  "Access denied for this project",
  "Unrecognized subject",
  "Invalid credentials",
  "Ticket expired or already used",
  "Path traversal rejected",
  "GitHub host not allowed",
  "Webhook signature invalid",
  "OIDC is not configured",
  "Local auth is disabled",
  "User is deactivated",
]);

export function toPublicError(err: unknown): { status: number; body: { error: string } } {
  if (err instanceof HttpError) {
    return { status: err.status, body: { error: err.message } };
  }
  if (err instanceof Error && allowedMessages.has(err.message)) {
    return { status: 400, body: { error: err.message } };
  }
  return { status: 500, body: { error: "Internal server error" } };
}
