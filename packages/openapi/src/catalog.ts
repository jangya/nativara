import { JsonSchemaSchema } from "@ainative/core";
import { z } from "zod";

const DescriptionSchema = z.string().max(20_000);

export const ServerDefinitionSchema = z
  .object({
    url: z.string().min(1).max(2_000),
    description: DescriptionSchema.optional(),
    variables: z
      .array(
        z
          .object({
            name: z.string().min(1).max(200),
            default: z.string(),
            enum: z.array(z.string()).min(1).optional(),
            description: DescriptionSchema.optional(),
          })
          .strict(),
      )
      .optional(),
  })
  .strict();

export const ParameterRecordSchema = z
  .object({
    name: z.string().min(1).max(200),
    location: z.enum(["path", "query", "header", "cookie"]),
    required: z.boolean(),
    description: DescriptionSchema.optional(),
    deprecated: z.boolean().optional(),
    style: z.string().min(1).max(100).optional(),
    explode: z.boolean().optional(),
    allowReserved: z.boolean().optional(),
    schema: JsonSchemaSchema.optional(),
  })
  .strict();

export const MediaTypeRecordSchema = z
  .object({
    mediaType: z.string().min(1).max(200),
    schema: JsonSchemaSchema.optional(),
  })
  .strict();

export const ResponseRecordSchema = z
  .object({
    statusCode: z.string().min(1).max(100),
    description: z.string().max(20_000).optional(),
    content: z.array(MediaTypeRecordSchema),
  })
  .strict();

export const RequestBodyRecordSchema = z
  .object({
    required: z.boolean(),
    description: DescriptionSchema.optional(),
    content: z.array(MediaTypeRecordSchema),
  })
  .strict();

const SecuritySchemeReferenceSchema = z
  .object({
    schemeName: z.string().min(1).max(200),
    scopes: z.array(z.string()),
  })
  .strict();

export const SecurityRequirementSchema = z
  .object({
    schemes: z.array(SecuritySchemeReferenceSchema),
  })
  .strict();

export const SecuritySchemeRecordSchema = z
  .object({
    name: z.string().min(1).max(200),
    type: z.enum(["apiKey", "http", "oauth2", "openIdConnect", "mutualTLS"]),
    description: DescriptionSchema.optional(),
    location: z.enum(["query", "header", "cookie"]).optional(),
    parameterName: z.string().min(1).max(200).optional(),
    scheme: z.string().min(1).max(200).optional(),
    bearerFormat: z.string().min(1).max(200).optional(),
    openIdConnectUrl: z.string().min(1).max(2_000).optional(),
    flows: JsonSchemaSchema.optional(),
  })
  .strict();

export const OperationRecordSchema = z
  .object({
    operationKey: z.string().min(1).max(2_500),
    method: z.enum([
      "GET",
      "PUT",
      "POST",
      "DELETE",
      "OPTIONS",
      "HEAD",
      "PATCH",
      "TRACE",
    ]),
    path: z.string().min(1).max(2_000),
    operationId: z.string().min(1).max(500).optional(),
    summary: z.string().max(2_000).optional(),
    description: DescriptionSchema.optional(),
    tags: z.array(z.string().min(1).max(200)).optional(),
    deprecated: z.boolean().optional(),
    servers: z.array(ServerDefinitionSchema),
    parameters: z.array(ParameterRecordSchema),
    requestBody: RequestBodyRecordSchema.optional(),
    responses: z.array(ResponseRecordSchema),
    security: z.array(SecurityRequirementSchema),
    httpEffect: z
      .object({
        readOnlyCandidate: z.boolean(),
        mutating: z.boolean(),
        destructive: z.boolean(),
      })
      .strict(),
  })
  .strict();

export const OperationCatalogSchema = z
  .object({
    schemaVersion: z.literal("1"),
    source: z
      .object({
        openapiVersion: z.string(),
        title: z.string().min(1).max(2_000),
        version: z.string().min(1).max(500),
        description: DescriptionSchema.optional(),
      })
      .strict(),
    sourceHash: z.string().regex(/^[a-f0-9]{64}$/u),
    catalogHash: z.string().regex(/^[a-f0-9]{64}$/u),
    securitySchemes: z.array(SecuritySchemeRecordSchema),
    operations: z.array(OperationRecordSchema),
  })
  .strict();

export type OperationCatalog = z.infer<typeof OperationCatalogSchema>;
export type OperationRecord = z.infer<typeof OperationRecordSchema>;
export type ParameterRecord = z.infer<typeof ParameterRecordSchema>;
export type RequestBodyRecord = z.infer<typeof RequestBodyRecordSchema>;
export type ResponseRecord = z.infer<typeof ResponseRecordSchema>;
export type SecurityRequirement = z.infer<typeof SecurityRequirementSchema>;
export type SecuritySchemeRecord = z.infer<typeof SecuritySchemeRecordSchema>;
export type ServerDefinition = z.infer<typeof ServerDefinitionSchema>;
