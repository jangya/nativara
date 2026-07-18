export type OpenApiErrorCode =
  | "SOURCE_TOO_LARGE"
  | "DOCUMENT_TOO_DEEP"
  | "DOCUMENT_TOO_COMPLEX"
  | "PARSE_ERROR"
  | "UNSUPPORTED_VERSION"
  | "INVALID_OPENAPI"
  | "TOO_MANY_REFERENCES"
  | "REMOTE_REFERENCE"
  | "UNRESOLVED_REFERENCE"
  | "CYCLIC_REFERENCE"
  | "INVALID_REFERENCE"
  | "TOO_MANY_OPERATIONS"
  | "DUPLICATE_OPERATION"
  | "DUPLICATE_PARAMETER";

export class OpenApiError extends Error {
  public readonly code: OpenApiErrorCode;

  public constructor(code: OpenApiErrorCode, message: string) {
    super(message);
    this.name = "OpenApiError";
    this.code = code;
  }
}
