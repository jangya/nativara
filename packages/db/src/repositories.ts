import { randomUUID } from "node:crypto";

import type { ValidatedInterfaceProposal } from "@ainative/analyzer";
import {
  AINativeInterfaceSchema,
  type StructuredError,
  type ToolDefinition,
} from "@ainative/core";
import type { OperationCatalog } from "@ainative/openapi";

import { DatabaseError, type DatabaseErrorCode } from "./errors.js";
import {
  DeploymentRecordSchema,
  InterfaceRevisionSchema,
  SourceRecordSchema,
  ToolEditSchema,
  type AnalyzingInterfaceRevision,
  type DeploymentRecord,
  type InterfaceRevision,
  type PublishedInterfaceRevision,
  type ReviewReadyInterfaceRevision,
  type SourceRecord,
  type ToolEdit,
} from "./schema.js";
import type { ReviewStore } from "./store.js";

export interface RepositoryOptions {
  createId(prefix: "source" | "interface"): string;
  now(): string;
}

const defaultOptions: RepositoryOptions = {
  createId: (prefix) => `${prefix}-${randomUUID()}`,
  now: () => new Date().toISOString(),
};

function fail(code: DatabaseErrorCode, message: string): never {
  throw new DatabaseError(code, message);
}

function expectation(revision: InterfaceRevision) {
  return {
    interfaceId: revision.interfaceId,
    revision: revision.revision,
    status: revision.status,
    updatedAt: revision.updatedAt,
  };
}

export class ReviewRepository {
  readonly #store: ReviewStore;
  readonly #options: RepositoryOptions;

  public constructor(
    store: ReviewStore,
    options: Partial<RepositoryOptions> = {},
  ) {
    this.#store = store;
    this.#options = { ...defaultOptions, ...options };
  }

  public async ensureIndexes(): Promise<void> {
    await this.#store.ensureIndexes();
  }

  public async ingestSource(catalog: OperationCatalog): Promise<SourceRecord> {
    const existing = await this.#store.findSourceByHash(catalog.sourceHash);
    if (existing !== null) {
      return existing;
    }
    const source = SourceRecordSchema.parse({
      id: this.#options.createId("source"),
      status: "INGESTED",
      sourceHash: catalog.sourceHash,
      catalog,
      createdAt: this.#options.now(),
    });
    if (await this.#store.insertSource(source)) {
      return source;
    }
    const raced = await this.#store.findSourceByHash(catalog.sourceHash);
    return raced ?? fail("CONCURRENT_MODIFICATION", "Source ingestion conflicted.");
  }

  public async getSource(id: string): Promise<SourceRecord> {
    const source = await this.#store.getSource(id);
    return source ?? fail("NOT_FOUND", "Source not found.");
  }

  public async listDeployments(): Promise<DeploymentRecord[]> {
    return this.#store.listDeployments();
  }

  public async startAnalysis(
    sourceId: string,
  ): Promise<AnalyzingInterfaceRevision> {
    await this.getSource(sourceId);
    const timestamp = this.#options.now();
    const revision = InterfaceRevisionSchema.parse({
      interfaceId: this.#options.createId("interface"),
      sourceId,
      revision: 1,
      status: "ANALYZING",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    if (revision.status !== "ANALYZING") {
      throw new Error("Analysis revision schema returned an unexpected variant.");
    }
    if (!(await this.#store.insertInterface(revision))) {
      return fail("CONCURRENT_MODIFICATION", "Analysis creation conflicted.");
    }
    return revision;
  }

  public async completeAnalysis(
    interfaceId: string,
    revision: number,
    proposal: ValidatedInterfaceProposal,
  ): Promise<ReviewReadyInterfaceRevision> {
    const current = await this.#requiredRevision(interfaceId, revision);
    if (current.status !== "ANALYZING") {
      return fail(
        "INVALID_LIFECYCLE_TRANSITION",
        "Only an analyzing interface can become ready for review.",
      );
    }
    const definition = AINativeInterfaceSchema.parse({
      schemaVersion: proposal.schemaVersion,
      id: interfaceId,
      revision,
      system: proposal.system,
      tools: proposal.tools,
      resources: proposal.resources,
      uiComponents: proposal.uiComponents,
      safetyPolicies: proposal.safetyPolicies,
    });
    const ready = InterfaceRevisionSchema.parse({
      ...current,
      status: "REVIEW_READY",
      definition,
      template: proposal.template,
      catalogHash: proposal.catalogHash,
      updatedAt: this.#options.now(),
    });
    if (ready.status !== "REVIEW_READY") {
      throw new Error("Ready revision schema returned an unexpected variant.");
    }
    if (!(await this.#store.replaceInterface(expectation(current), ready))) {
      return fail("CONCURRENT_MODIFICATION", "Analysis completion conflicted.");
    }
    return ready;
  }

  public async failAnalysis(
    interfaceId: string,
    revision: number,
    error: StructuredError,
  ): Promise<InterfaceRevision> {
    const current = await this.#requiredRevision(interfaceId, revision);
    if (current.status !== "ANALYZING") {
      return fail(
        "INVALID_LIFECYCLE_TRANSITION",
        "Only an analyzing interface can fail analysis.",
      );
    }
    const failed = InterfaceRevisionSchema.parse({
      ...current,
      status: "FAILED",
      error,
      updatedAt: this.#options.now(),
    });
    if (!(await this.#store.replaceInterface(expectation(current), failed))) {
      return fail("CONCURRENT_MODIFICATION", "Analysis failure conflicted.");
    }
    return failed;
  }

  public async getLatestInterface(interfaceId: string): Promise<InterfaceRevision> {
    const revision = await this.#store.getLatestInterface(interfaceId);
    return revision ?? fail("NOT_FOUND", "Interface not found.");
  }

  public async getInterfaceRevision(
    interfaceId: string,
    revision: number,
  ): Promise<InterfaceRevision | null> {
    return this.#store.getInterfaceRevision(interfaceId, revision);
  }

  public async getDeployment(deploymentId: string): Promise<DeploymentRecord> {
    const match = /^deployment-(.+)-r([1-9][0-9]*)$/u.exec(deploymentId);
    if (match === null) {
      return fail("NOT_FOUND", "Deployment not found.");
    }
    const deployment = await this.#store.getDeployment(match[1]!, Number(match[2]));
    return deployment ?? fail("NOT_FOUND", "Deployment not found.");
  }

  public async editTool(
    interfaceId: string,
    toolId: string,
    candidate: unknown,
  ): Promise<ReviewReadyInterfaceRevision> {
    const parsed = ToolEditSchema.safeParse(candidate);
    if (!parsed.success) {
      return fail("INVALID_TOOL_EDIT", "The requested tool edit is not allowed.");
    }
    const latest = await this.getLatestInterface(interfaceId);
    if (latest.status !== "REVIEW_READY" && latest.status !== "PUBLISHED") {
      return fail(
        "INVALID_LIFECYCLE_TRANSITION",
        "Only review-ready or published interfaces may be edited.",
      );
    }
    const definition = this.#editedDefinition(latest.definition, toolId, parsed.data);
    const timestamp = this.#options.now();
    if (latest.status === "PUBLISHED") {
      const draft = InterfaceRevisionSchema.parse({
        ...latest,
        revision: latest.revision + 1,
        status: "REVIEW_READY",
        definition: { ...definition, revision: latest.revision + 1 },
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      if (draft.status !== "REVIEW_READY") {
        throw new Error("Draft schema returned an unexpected variant.");
      }
      if (!(await this.#store.insertInterface(draft))) {
        return fail("CONCURRENT_MODIFICATION", "Draft creation conflicted.");
      }
      return draft;
    }
    const edited = InterfaceRevisionSchema.parse({
      ...latest,
      definition,
      updatedAt: timestamp,
    });
    if (edited.status !== "REVIEW_READY") {
      throw new Error("Edited revision schema returned an unexpected variant.");
    }
    if (!(await this.#store.replaceInterface(expectation(latest), edited))) {
      return fail("CONCURRENT_MODIFICATION", "Tool edit conflicted.");
    }
    return edited;
  }

  public async publish(
    interfaceId: string,
    revision: number,
  ): Promise<DeploymentRecord> {
    const current = await this.#requiredRevision(interfaceId, revision);
    if (current.status === "PUBLISHED") {
      return this.#deploymentFor(current);
    }
    if (current.status !== "REVIEW_READY") {
      return fail(
        "INVALID_LIFECYCLE_TRANSITION",
        "Only a review-ready interface can be published.",
      );
    }
    const latest = await this.getLatestInterface(interfaceId);
    if (latest.revision !== revision) {
      return fail("STALE_REVISION", "Only the latest draft revision can be published.");
    }
    const published = InterfaceRevisionSchema.parse({
      ...current,
      status: "PUBLISHED",
      updatedAt: this.#options.now(),
    });
    if (published.status !== "PUBLISHED") {
      throw new Error("Published revision schema returned an unexpected variant.");
    }
    if (!(await this.#store.replaceInterface(expectation(current), published))) {
      const raced = await this.#requiredRevision(interfaceId, revision);
      if (raced.status !== "PUBLISHED") {
        return fail("CONCURRENT_MODIFICATION", "Publication conflicted.");
      }
      return this.#deploymentFor(raced);
    }
    return this.#deploymentFor(published);
  }

  async #deploymentFor(
    published: PublishedInterfaceRevision,
  ): Promise<DeploymentRecord> {
    const existing = await this.#store.getDeployment(
      published.interfaceId,
      published.revision,
    );
    if (existing !== null) {
      return existing;
    }
    const deployment = DeploymentRecordSchema.parse({
      deploymentId: `deployment-${published.interfaceId}-r${published.revision}`,
      interfaceId: published.interfaceId,
      revision: published.revision,
      catalogHash: published.catalogHash,
      definition: published.definition,
      createdAt: this.#options.now(),
    });
    if (await this.#store.insertDeployment(deployment)) {
      return deployment;
    }
    const raced = await this.#store.getDeployment(
      published.interfaceId,
      published.revision,
    );
    return raced ?? fail("CONCURRENT_MODIFICATION", "Deployment creation conflicted.");
  }

  #editedDefinition(
    definition: ReviewReadyInterfaceRevision["definition"],
    toolId: string,
    edit: ToolEdit,
  ) {
    const tools = definition.tools.map((tool) =>
      tool.id === toolId ? this.#editedTool(tool, edit) : tool,
    );
    if (!tools.some((tool) => tool.id === toolId)) {
      return fail("NOT_FOUND", "Tool not found.");
    }
    const parsed = AINativeInterfaceSchema.safeParse({ ...definition, tools });
    if (!parsed.success) {
      return fail("INVALID_TOOL_EDIT", "The requested tool edit is not safe.");
    }
    return parsed.data;
  }

  #editedTool(tool: ToolDefinition, edit: ToolEdit): ToolDefinition {
    const edited = {
      ...tool,
      ...(edit.name === undefined ? {} : { name: edit.name }),
      ...(edit.title === undefined ? {} : { title: edit.title }),
      ...(edit.description === undefined
        ? {}
        : { description: edit.description }),
      ...(edit.availability === undefined
        ? {}
        : { availability: edit.availability }),
    };
    if (edit.availability === "disabled") {
      return { ...edited, disabledReason: edit.disabledReason };
    }
    if (edit.availability === "enabled") {
      const enabled = { ...edited };
      delete enabled.disabledReason;
      return enabled;
    }
    return edited;
  }

  async #requiredRevision(
    interfaceId: string,
    revision: number,
  ): Promise<InterfaceRevision> {
    const record = await this.#store.getInterfaceRevision(interfaceId, revision);
    return record ?? fail("NOT_FOUND", "Interface revision not found.");
  }
}
