import { z } from "zod";

import { structuredValidationError, type StructuredError } from "./errors.js";
import { JsonSchemaSchema, JsonValueSchema } from "./json.js";

const IdentifierSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/u);
const NameSchema = z.string().min(1).max(200);
const DescriptionSchema = z.string().min(1).max(2_000);
const JsonPathSegmentSchema = z.union([
  z.string().min(1).max(200),
  z.number().int().nonnegative(),
]);

function requireUniqueValues<T>(
  items: readonly T[],
  valueOf: (item: T) => string,
  collectionPath: string,
  fieldPath: string,
  message: string,
  context: z.RefinementCtx,
): void {
  const values = new Set<string>();
  items.forEach((item, index) => {
    const value = valueOf(item);
    if (values.has(value)) {
      context.addIssue({
        code: "custom",
        path: [collectionPath, index, fieldPath],
        message,
      });
    }
    values.add(value);
  });
}

export const JsonPathSchema = z
  .array(JsonPathSegmentSchema)
  .min(1, { error: "A path must contain at least one segment." })
  .max(50);
export type JsonPath = z.infer<typeof JsonPathSchema>;

export const FieldProjectionSchema = z
  .object({
    sourcePath: JsonPathSchema,
    targetPath: JsonPathSchema,
  })
  .strict();
export type FieldProjection = z.infer<typeof FieldProjectionSchema>;

const InputParameterSourceSchema = z
  .object({
    kind: z.literal("input"),
    path: JsonPathSchema,
  })
  .strict();
const LiteralParameterSourceSchema = z
  .object({
    kind: z.literal("literal"),
    value: JsonValueSchema,
  })
  .strict();

export const ParameterSourceSchema = z.discriminatedUnion("kind", [
  InputParameterSourceSchema,
  LiteralParameterSourceSchema,
]);
export type ParameterSource = z.infer<typeof ParameterSourceSchema>;

export const ParameterMappingSchema = z
  .object({
    parameterName: z.string().min(1).max(200),
    source: ParameterSourceSchema,
  })
  .strict();
export type ParameterMapping = z.infer<typeof ParameterMappingSchema>;

export const OperationBindingSchema = z
  .object({
    operationKey: z.string().min(1).max(500),
    parameterMappings: z.array(ParameterMappingSchema).max(200),
    responseProjection: z.array(FieldProjectionSchema).min(1).max(200).optional(),
  })
  .strict()
  .superRefine((binding, context) => {
    const names = new Set<string>();
    binding.parameterMappings.forEach((mapping, index) => {
      if (names.has(mapping.parameterName)) {
        context.addIssue({
          code: "custom",
          path: ["parameterMappings", index, "parameterName"],
          message: "Each operation parameter may be mapped only once.",
        });
      }
      names.add(mapping.parameterName);
    });
  });
export type OperationBinding = z.infer<typeof OperationBindingSchema>;

const SingleExecutionPlanSchema = z
  .object({
    kind: z.literal("single"),
    operation: OperationBindingSchema,
  })
  .strict();
const ParallelExecutionPlanSchema = z
  .object({
    kind: z.literal("parallel"),
    operations: z.array(OperationBindingSchema).min(2).max(10),
    maxConcurrency: z.number().int().min(1).max(10),
  })
  .strict()
  .superRefine((plan, context) => {
    if (plan.maxConcurrency > plan.operations.length) {
      context.addIssue({
        code: "custom",
        path: ["maxConcurrency"],
        message: "Maximum concurrency cannot exceed the operation count.",
      });
    }
  });

export const ExecutionPlanSchema = z.discriminatedUnion(
  "kind",
  [SingleExecutionPlanSchema, ParallelExecutionPlanSchema],
  { error: 'Invalid input: expected "single" or "parallel"' },
);
export type ExecutionPlan = z.infer<typeof ExecutionPlanSchema>;

export const SafetyClassificationSchema = z
  .object({
    readOnly: z.boolean(),
    destructive: z.boolean(),
    openWorld: z.boolean(),
    sensitivity: z.enum(["none", "reads_sensitive", "writes_sensitive"]),
    rationale: DescriptionSchema,
  })
  .strict();
export type SafetyClassification = z.infer<typeof SafetyClassificationSchema>;

const ChartMappingSchema = z
  .object({
    x: JsonPathSchema,
    series: z
      .array(
        z
          .object({
            label: NameSchema,
            path: JsonPathSchema,
          })
          .strict(),
      )
      .min(1)
      .max(20),
  })
  .strict();
const TableMappingSchema = z
  .object({
    rows: JsonPathSchema,
    columns: z
      .array(
        z
          .object({
            label: NameSchema,
            path: JsonPathSchema,
          })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict();
const SummaryMappingSchema = z
  .object({
    fields: z
      .array(
        z
          .object({
            label: NameSchema,
            path: JsonPathSchema,
          })
          .strict(),
      )
      .min(1)
      .max(20),
  })
  .strict();

export const PresentationDefinitionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("chart"),
      componentId: IdentifierSchema,
      mapping: ChartMappingSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("table"),
      componentId: IdentifierSchema,
      mapping: TableMappingSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("summary"),
      componentId: IdentifierSchema,
      mapping: SummaryMappingSchema,
    })
    .strict(),
]);
export type PresentationDefinition = z.infer<
  typeof PresentationDefinitionSchema
>;

export const ToolDefinitionSchema = z
  .object({
    id: IdentifierSchema,
    name: IdentifierSchema,
    title: NameSchema,
    description: DescriptionSchema,
    inputSchema: JsonSchemaSchema,
    outputSchema: JsonSchemaSchema,
    execution: ExecutionPlanSchema,
    safety: SafetyClassificationSchema,
    availability: z.enum(["enabled", "disabled"]),
    disabledReason: DescriptionSchema.optional(),
    presentation: PresentationDefinitionSchema.optional(),
  })
  .strict()
  .superRefine((tool, context) => {
    const isSafeToEnable =
      tool.safety.readOnly &&
      !tool.safety.destructive &&
      tool.safety.sensitivity !== "writes_sensitive";
    if (tool.availability === "enabled" && !isSafeToEnable) {
      context.addIssue({
        code: "custom",
        path: ["availability"],
        message:
          "Enabled tools must be read-only, non-destructive, and must not write sensitive data.",
      });
    }
    if (tool.availability === "disabled" && tool.disabledReason === undefined) {
      context.addIssue({
        code: "custom",
        path: ["disabledReason"],
        message: "Disabled tools must include a reason.",
      });
    }
    if (tool.availability === "enabled" && tool.disabledReason !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["disabledReason"],
        message: "Enabled tools cannot include a disabled reason.",
      });
    }
  });
export type ToolDefinition = z.infer<typeof ToolDefinitionSchema>;

export const SystemDefinitionSchema = z
  .object({
    id: IdentifierSchema,
    name: NameSchema,
    allowedOrigin: z
      .url()
      .refine((value) => {
        const url = new URL(value);
        return (
          url.protocol === "https:" &&
          url.username === "" &&
          url.password === "" &&
          url.pathname === "/" &&
          url.search === "" &&
          url.hash === ""
        );
      }, "Allowed origins must be HTTPS origins without credentials, paths, queries, or fragments."),
    credentialBindingId: IdentifierSchema.optional(),
  })
  .strict();
export type SystemDefinition = z.infer<typeof SystemDefinitionSchema>;

export const ResourceDefinitionSchema = z
  .object({
    id: IdentifierSchema,
    name: NameSchema,
    description: DescriptionSchema,
    mimeType: z.string().min(3).max(200).regex(/^[^\s/]+\/[^\s/]+$/u),
    content: JsonValueSchema,
  })
  .strict();
export type ResourceDefinition = z.infer<typeof ResourceDefinitionSchema>;

const UIComponentKindSchema = z.enum(["chart", "table", "summary"]);
export const UIComponentDefinitionSchema = z
  .object({
    id: IdentifierSchema,
    kind: UIComponentKindSchema,
    name: NameSchema,
    description: DescriptionSchema,
  })
  .strict();
export type UIComponentDefinition = z.infer<typeof UIComponentDefinitionSchema>;

const SafetyPolicyRuleSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("require_read_only") }).strict(),
  z.object({ kind: z.literal("forbid_destructive") }).strict(),
  z
    .object({
      kind: z.literal("forbid_sensitivity"),
      sensitivity: z.enum(["reads_sensitive", "writes_sensitive"]),
    })
    .strict(),
]);
export const SafetyPolicySchema = z
  .object({
    id: IdentifierSchema,
    name: NameSchema,
    description: DescriptionSchema,
    rules: z.array(SafetyPolicyRuleSchema).min(1).max(20),
  })
  .strict();
export type SafetyPolicy = z.infer<typeof SafetyPolicySchema>;

export const ToolExecutionResultSchema = z
  .object({
    toolId: IdentifierSchema,
    output: JsonValueSchema,
  })
  .strict();
export type ToolExecutionResult = z.infer<typeof ToolExecutionResultSchema>;

export const AINativeInterfaceSchema = z
  .object({
    schemaVersion: z.literal("1"),
    id: IdentifierSchema,
    revision: z.number().int().positive(),
    system: SystemDefinitionSchema,
    tools: z.array(ToolDefinitionSchema).max(100),
    resources: z.array(ResourceDefinitionSchema).max(100),
    uiComponents: z.array(UIComponentDefinitionSchema).max(20),
    safetyPolicies: z.array(SafetyPolicySchema).max(20),
  })
  .strict()
  .superRefine((interfaceDefinition, context) => {
    requireUniqueValues(
      interfaceDefinition.tools,
      (tool) => tool.id,
      "tools",
      "id",
      "Tool IDs must be unique within an interface.",
      context,
    );
    requireUniqueValues(
      interfaceDefinition.tools,
      (tool) => tool.name,
      "tools",
      "name",
      "Tool names must be unique within an interface.",
      context,
    );
    requireUniqueValues(
      interfaceDefinition.resources,
      (resource) => resource.id,
      "resources",
      "id",
      "Resource IDs must be unique within an interface.",
      context,
    );
    requireUniqueValues(
      interfaceDefinition.uiComponents,
      (component) => component.id,
      "uiComponents",
      "id",
      "UI component IDs must be unique within an interface.",
      context,
    );
    requireUniqueValues(
      interfaceDefinition.safetyPolicies,
      (policy) => policy.id,
      "safetyPolicies",
      "id",
      "Safety policy IDs must be unique within an interface.",
      context,
    );
    const componentKinds = new Map(
      interfaceDefinition.uiComponents.map((component) => [
        component.id,
        component.kind,
      ]),
    );
    interfaceDefinition.tools.forEach((tool, index) => {
      if (tool.presentation === undefined) {
        return;
      }
      const componentKind = componentKinds.get(tool.presentation.componentId);
      if (componentKind === undefined) {
        context.addIssue({
          code: "custom",
          path: ["tools", index, "presentation", "componentId"],
          message: "Presentation components must be declared by the interface.",
        });
      } else if (componentKind !== tool.presentation.kind) {
        context.addIssue({
          code: "custom",
          path: ["tools", index, "presentation", "componentId"],
          message: "Presentation and component kinds must match.",
        });
      }
    });
  });
export type AINativeInterface = z.infer<typeof AINativeInterfaceSchema>;

export type InterfaceValidationResult =
  | { success: true; data: AINativeInterface }
  | { success: false; error: StructuredError };

export function validateAINativeInterface(
  candidate: unknown,
): InterfaceValidationResult {
  const result = AINativeInterfaceSchema.safeParse(candidate);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, error: structuredValidationError(result.error) };
}
