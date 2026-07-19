export type RuntimeErrorCode =
  | "INVALID_BINDING"
  | "INVALID_INPUT"
  | "NETWORK_POLICY_VIOLATION"
  | "TOOL_UNAVAILABLE"
  | "UPSTREAM_ERROR"
  | "UPSTREAM_REDIRECT"
  | "UPSTREAM_RESPONSE_TOO_LARGE"
  | "UPSTREAM_SCHEMA_MISMATCH"
  | "UPSTREAM_TIMEOUT";

export class RuntimeError extends Error {
  public constructor(
    public readonly code: RuntimeErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "RuntimeError";
  }
}

export function runtimeFail(code: RuntimeErrorCode, message: string): never {
  throw new RuntimeError(code, message);
}
