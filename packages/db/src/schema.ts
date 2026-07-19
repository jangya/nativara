import {
  AINativeInterfaceSchema,
  StructuredErrorSchema,
} from "@ainative/core";
import { OperationCatalogSchema } from "@ainative/openapi";
import { z } from "zod";

const IdentifierSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/u);
const TimestampSchema = z.string().datetime({ offset: true });
const TemplateReferenceSchema = z
  .object({
    id: IdentifierSchema,
    version: z.string().min(1).max(100),
  })
  .strict();

export const SourceRecordSchema = z
  .object({
    id: IdentifierSchema,
    status: z.literal("INGESTED"),
    sourceHash: z.string().regex(/^[a-f0-9]{64}$/u),
    catalog: OperationCatalogSchema,
    createdAt: TimestampSchema,
  })
  .strict();
export type SourceRecord = z.infer<typeof SourceRecordSchema>;

const InterfaceRevisionBaseSchema = z.object({
  interfaceId: IdentifierSchema,
  sourceId: IdentifierSchema,
  revision: z.number().int().positive(),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
});

export const AnalyzingInterfaceRevisionSchema = InterfaceRevisionBaseSchema.extend({
  status: z.literal("ANALYZING"),
}).strict();
export const ReviewReadyInterfaceRevisionSchema =
  InterfaceRevisionBaseSchema.extend({
    status: z.literal("REVIEW_READY"),
    definition: AINativeInterfaceSchema,
    template: TemplateReferenceSchema,
    catalogHash: z.string().regex(/^[a-f0-9]{64}$/u),
  }).strict();
export const PublishedInterfaceRevisionSchema =
  InterfaceRevisionBaseSchema.extend({
    status: z.literal("PUBLISHED"),
    definition: AINativeInterfaceSchema,
    template: TemplateReferenceSchema,
    catalogHash: z.string().regex(/^[a-f0-9]{64}$/u),
  }).strict();
export const FailedInterfaceRevisionSchema = InterfaceRevisionBaseSchema.extend({
  status: z.literal("FAILED"),
  error: StructuredErrorSchema,
}).strict();
export const RejectedInterfaceRevisionSchema =
  InterfaceRevisionBaseSchema.extend({
    status: z.literal("REJECTED"),
    definition: AINativeInterfaceSchema,
    template: TemplateReferenceSchema,
    catalogHash: z.string().regex(/^[a-f0-9]{64}$/u),
    rejectionReason: z.string().min(1).max(2_000),
  }).strict();

export const InterfaceRevisionSchema = z.discriminatedUnion("status", [
  AnalyzingInterfaceRevisionSchema,
  ReviewReadyInterfaceRevisionSchema,
  PublishedInterfaceRevisionSchema,
  FailedInterfaceRevisionSchema,
  RejectedInterfaceRevisionSchema,
]);
export type InterfaceRevision = z.infer<typeof InterfaceRevisionSchema>;
export type AnalyzingInterfaceRevision = z.infer<
  typeof AnalyzingInterfaceRevisionSchema
>;
export type ReviewReadyInterfaceRevision = z.infer<
  typeof ReviewReadyInterfaceRevisionSchema
>;
export type PublishedInterfaceRevision = z.infer<
  typeof PublishedInterfaceRevisionSchema
>;

export const DeploymentRecordSchema = z
  .object({
    deploymentId: IdentifierSchema,
    interfaceId: IdentifierSchema,
    revision: z.number().int().positive(),
    catalogHash: z.string().regex(/^[a-f0-9]{64}$/u),
    definition: AINativeInterfaceSchema,
    createdAt: TimestampSchema,
  })
  .strict();
export type DeploymentRecord = z.infer<typeof DeploymentRecordSchema>;

export const ToolEditSchema = z
  .object({
    name: IdentifierSchema.optional(),
    title: z.string().min(1).max(200).optional(),
    description: z.string().min(1).max(2_000).optional(),
    availability: z.enum(["enabled", "disabled"]).optional(),
    disabledReason: z.string().min(1).max(2_000).optional(),
  })
  .strict()
  .superRefine((edit, context) => {
    if (Object.keys(edit).length === 0) {
      context.addIssue({
        code: "custom",
        message: "At least one review field must be provided.",
      });
    }
    if (
      edit.disabledReason !== undefined &&
      edit.availability !== "disabled"
    ) {
      context.addIssue({
        code: "custom",
        path: ["disabledReason"],
        message: "A disabled reason may only accompany a disabled tool.",
      });
    }
    if (
      edit.availability === "disabled" &&
      edit.disabledReason === undefined
    ) {
      context.addIssue({
        code: "custom",
        path: ["disabledReason"],
        message: "Disabling a tool requires a reason.",
      });
    }
  });
export type ToolEdit = z.infer<typeof ToolEditSchema>;
