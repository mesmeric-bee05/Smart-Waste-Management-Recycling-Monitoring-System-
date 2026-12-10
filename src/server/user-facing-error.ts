/**
 * An error whose message is written for the person using the app.
 *
 * Server actions show this message to the user as-is. Unexpected errors (for
 * example a database failure) are still replaced by a generic message so that
 * internal details cannot leak.
 */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}
