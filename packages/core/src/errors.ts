import { z } from "zod";

import { JsonValueSchema } from "./json.js";

const ErrorCodeSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/u);

export const StructuredErrorSchema = z
  .object({
    code: ErrorCodeSchema,
    message: z.string().min(1).max(1_000),
    requestId: z.string().min(1).max(200).optional(),
    details: JsonValueSchema.optional(),
  })
  .strict();

export type StructuredError = z.infer<typeof StructuredErrorSchema>;

export const ErrorEnvelopeSchema = z
  .object({
    error: StructuredErrorSchema,
  })
  .strict();

export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;

export function structuredValidationError(error: z.ZodError): StructuredError {
  return {
    code: "VALIDATION_ERROR",
    message: "The AI-native interface could not be validated.",
    details: {
      issues: error.issues.map((issue) => ({
        code: issue.code,
        path: issue.path.map((segment) =>
          typeof segment === "symbol" ? segment.toString() : segment,
        ),
        message: issue.message,
      })),
    },
  };
}
