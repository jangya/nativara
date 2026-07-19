import { readFile } from "node:fs/promises";

import {
  TemplateAnalysisProvider,
  validateProposal,
} from "@ainative/analyzer";
import { normalizeOpenApi } from "@ainative/openapi";
import { describe, expect, it } from "vitest";

import {
  DatabaseError,
  MemoryReviewStore,
  MongoReviewStore,
  ReviewRepository,
} from "../src/index.js";

const openMeteoFixture = new URL(
  "../../../fixtures/open-meteo/openapi.yml",
  import.meta.url,
);

async function setupRepository() {
  const catalog = normalizeOpenApi(await readFile(openMeteoFixture, "utf8"));
  const untrusted = await new TemplateAnalysisProvider().analyze(catalog);
  const proposal = validateProposal(catalog, untrusted);
  let sequence = 0;
  const repository = new ReviewRepository(new MemoryReviewStore(), {
    createId: (prefix) => `${prefix}-${++sequence}`,
    now: () => "2026-07-19T00:00:00.000Z",
  });
  const source = await repository.ingestSource(catalog);
  return { catalog, proposal, repository, source };
}

async function createReadyInterface() {
  const setup = await setupRepository();
  const analyzing = await setup.repository.startAnalysis(setup.source.id);
  const ready = await setup.repository.completeAnalysis(
    analyzing.interfaceId,
    analyzing.revision,
    setup.proposal,
  );
  return { ...setup, analyzing, ready };
}

describe("ReviewRepository", () => {
  it("enforces analysis and publication lifecycle transitions", async () => {
    const { proposal, repository, source } = await setupRepository();
    const analyzing = await repository.startAnalysis(source.id);

    await expect(
      repository.publish(analyzing.interfaceId, analyzing.revision),
    ).rejects.toEqual(
      expect.objectContaining<Partial<DatabaseError>>({
        code: "INVALID_LIFECYCLE_TRANSITION",
      }),
    );

    const ready = await repository.completeAnalysis(
      analyzing.interfaceId,
      analyzing.revision,
      proposal,
    );
    expect(ready.status).toBe("REVIEW_READY");
    await expect(
      repository.completeAnalysis(
        analyzing.interfaceId,
        analyzing.revision,
        proposal,
      ),
    ).rejects.toEqual(
      expect.objectContaining({ code: "INVALID_LIFECYCLE_TRANSITION" }),
    );
  });

  it("rejects edits to operation bindings", async () => {
    const { ready, repository } = await createReadyInterface();

    await expect(
      repository.editTool(ready.interfaceId, "current-weather", {
        execution: {
          kind: "single",
          operation: {
            operationKey: "GET /invented",
            parameterMappings: [],
          },
        },
      }),
    ).rejects.toEqual(
      expect.objectContaining({ code: "INVALID_TOOL_EDIT" }),
    );
  });

  it("publishes one immutable deployment idempotently", async () => {
    const { ready, repository } = await createReadyInterface();

    const first = await repository.publish(ready.interfaceId, ready.revision);
    const second = await repository.publish(ready.interfaceId, ready.revision);

    expect(second).toEqual(first);
    expect(first.definition).toEqual(ready.definition);
    expect(first.deploymentId).toBe("deployment-interface-2-r1");
  });

  it("lists published deployments for the operations dashboard", async () => {
    const { ready, repository } = await createReadyInterface();
    const deployment = await repository.publish(ready.interfaceId, ready.revision);

    await expect(repository.listDeployments()).resolves.toEqual([deployment]);
  });

  it("creates a new review revision when a published interface is edited", async () => {
    const { ready, repository } = await createReadyInterface();
    await repository.publish(ready.interfaceId, ready.revision);

    const edited = await repository.editTool(
      ready.interfaceId,
      "current-weather",
      { title: "Current conditions" },
    );
    const published = await repository.getInterfaceRevision(
      ready.interfaceId,
      1,
    );
    if (published?.status !== "PUBLISHED") {
      throw new Error("Expected revision one to remain published.");
    }

    expect(edited).toMatchObject({ revision: 2, status: "REVIEW_READY" });
    expect(edited.definition.tools[0]?.title).toBe("Current conditions");
    expect(published).toMatchObject({
      revision: 1,
      status: "PUBLISHED",
    });
    expect(published.definition.tools[0]?.title).toBe("Get current weather");
  });

  it("keeps a published revision idempotent after a newer draft exists", async () => {
    const { ready, repository } = await createReadyInterface();
    const originalDeployment = await repository.publish(
      ready.interfaceId,
      ready.revision,
    );
    const edited = await repository.editTool(
      ready.interfaceId,
      "current-weather",
      { title: "Current conditions" },
    );

    await expect(repository.publish(ready.interfaceId, 1)).resolves.toEqual(
      originalDeployment,
    );
    await expect(
      repository.publish(edited.interfaceId, edited.revision),
    ).resolves.toMatchObject({ revision: 2 });
  });

  it("declares unique indexes for source, revision, and publication identity", () => {
    expect(MongoReviewStore.requiredIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          collection: "sources",
          keys: { "record.sourceHash": 1 },
          unique: true,
        }),
        expect.objectContaining({
          collection: "interfaceRevisions",
          keys: { "record.interfaceId": 1, "record.revision": 1 },
          unique: true,
        }),
        expect.objectContaining({
          collection: "deployments",
          keys: { "record.interfaceId": 1, "record.revision": 1 },
          unique: true,
        }),
      ]),
    );
  });
});
