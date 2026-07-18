import { readFile, stat } from "node:fs/promises";

import { parse } from "yaml";
import { describe, expect, it } from "vitest";

const fixtureUrl = new URL("../fixtures/open-meteo/openapi.yml", import.meta.url);
const maximumFixtureBytes = 2 * 1024 * 1024;

interface OpenApiDocument {
  openapi?: unknown;
  paths?: unknown;
}

describe("Open-Meteo fixture", () => {
  it("is readable and stays below the ingestion size limit", async () => {
    const fixtureStats = await stat(fixtureUrl);

    expect(fixtureStats.isFile()).toBe(true);
    expect(fixtureStats.size).toBeGreaterThan(0);
    expect(fixtureStats.size).toBeLessThanOrEqual(maximumFixtureBytes);
  });

  it("parses as an OpenAPI 3.x document with operations", async () => {
    const source = await readFile(fixtureUrl, "utf8");
    const document = parse(source) as OpenApiDocument;

    expect(document.openapi).toEqual(expect.stringMatching(/^3\./u));
    expect(document.paths).toBeTypeOf("object");
    expect(Object.keys(document.paths as object).length).toBeGreaterThan(0);
  });
});
