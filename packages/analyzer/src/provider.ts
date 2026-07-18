import {
  ExecutionPlanSchema,
  SafetyClassificationSchema,
  SafetyPolicySchema,
  type AINativeInterface,
} from "@ainative/core";
import type { OperationCatalog } from "@ainative/openapi";
import { z } from "zod";

const IdentifierSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/u);
const NameSchema = z.string().min(1).max(200);
const DescriptionSchema = z.string().min(1).max(2_000);

export const ProposedToolSchema = z
  .object({
    id: IdentifierSchema,
    name: IdentifierSchema,
    title: NameSchema,
    description: DescriptionSchema,
    execution: ExecutionPlanSchema,
    safety: SafetyClassificationSchema,
    availability: z.enum(["enabled", "disabled"]),
    disabledReason: DescriptionSchema.optional(),
  })
  .strict()
  .superRefine((tool, context) => {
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
export type ProposedTool = z.infer<typeof ProposedToolSchema>;

export const UntrustedInterfaceProposalSchema = z
  .object({
    schemaVersion: z.literal("1"),
    template: z
      .object({
        id: IdentifierSchema,
        version: z.string().min(1).max(100),
      })
      .strict(),
    system: z
      .object({
        id: IdentifierSchema,
        name: NameSchema,
      })
      .strict(),
    tools: z.array(ProposedToolSchema).min(1).max(100),
    safetyPolicies: z.array(SafetyPolicySchema).max(20),
  })
  .strict();
export type UntrustedInterfaceProposal = z.infer<
  typeof UntrustedInterfaceProposalSchema
>;

export type ValidatedInterfaceProposal = Omit<
  AINativeInterface,
  "id" | "revision"
> & {
  template: UntrustedInterfaceProposal["template"];
  catalogHash: string;
};

export interface AnalysisProvider {
  analyze(catalog: OperationCatalog): Promise<UntrustedInterfaceProposal>;
}
