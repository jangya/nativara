import type { JsonSchema } from "@ainative/core";
import { Ajv, type AnySchema, type ValidateFunction } from "ajv";

import { runtimeFail, type RuntimeErrorCode } from "./errors.js";

const ajv = new Ajv({ strict: false, logger: false });
const validators = new Map<string, ValidateFunction>();
const MAX_CACHED_SCHEMAS = 500;

function validator(schema: JsonSchema, errorCode: RuntimeErrorCode) {
  const key = JSON.stringify(schema);
  const cached = validators.get(key);
  if (cached !== undefined) {
    return cached;
  }
  let compiled: ValidateFunction;
  try {
    compiled = ajv.compile(schema as AnySchema);
  } catch {
    return runtimeFail(errorCode, "A runtime schema could not be compiled safely.");
  }
  if (validators.size >= MAX_CACHED_SCHEMAS) {
    validators.clear();
  }
  validators.set(key, compiled);
  return compiled;
}

export function assertMatchesSchema(
  schema: JsonSchema,
  value: unknown,
  errorCode: RuntimeErrorCode,
  message: string,
): void {
  if (!validator(schema, errorCode)(value)) {
    runtimeFail(errorCode, message);
  }
}
