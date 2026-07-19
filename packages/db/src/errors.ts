export type DatabaseErrorCode =
  | "NOT_FOUND"
  | "INVALID_LIFECYCLE_TRANSITION"
  | "INVALID_TOOL_EDIT"
  | "STALE_REVISION"
  | "CONCURRENT_MODIFICATION";

export class DatabaseError extends Error {
  public readonly code: DatabaseErrorCode;

  public constructor(code: DatabaseErrorCode, message: string) {
    super(message);
    this.name = "DatabaseError";
    this.code = code;
  }
}
