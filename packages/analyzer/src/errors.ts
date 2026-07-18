export type AnalyzerErrorCode =
  | "NO_ANALYSIS_TEMPLATE"
  | "INVALID_ANALYSIS_PROPOSAL"
  | "UNKNOWN_OPERATION"
  | "UNKNOWN_PARAMETER"
  | "UNSUPPORTED_PARAMETER_LOCATION"
  | "MISSING_REQUIRED_PARAMETER"
  | "INVALID_PARAMETER_SOURCE"
  | "UNKNOWN_RESPONSE_FIELD"
  | "INVALID_SAFETY_CLASSIFICATION"
  | "UNSAFE_ENABLEMENT"
  | "UNSUPPORTED_AUTH"
  | "UNSUPPORTED_SERVER";

export class AnalyzerError extends Error {
  public readonly code: AnalyzerErrorCode;

  public constructor(code: AnalyzerErrorCode, message: string) {
    super(message);
    this.name = "AnalyzerError";
    this.code = code;
  }
}
