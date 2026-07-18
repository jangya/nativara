import { readFile, readdir } from "node:fs/promises";
import { extname, join } from "node:path";

import { describe, expect, it } from "vitest";

const packageRoot = new URL("../", import.meta.url);
const sourceRoot = new URL("../src/", import.meta.url);
const bannedPackageNames = [
  "@modelcontextprotocol/sdk",
  "openai",
  "mongodb",
  "next",
  "react",
  "express",
];

function isBannedModule(moduleName: string): boolean {
  return bannedPackageNames.some(
    (packageName) =>
      moduleName === packageName || moduleName.startsWith(`${packageName}/`),
  );
}

async function listTypeScriptFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory()
        ? listTypeScriptFiles(path)
        : extname(entry.name) === ".ts"
          ? [path]
          : [];
    }),
  );

  return nested.flat();
}

describe("core dependency boundary", () => {
  it("declares no protocol, OpenAI, database, or web-framework dependency", async () => {
    const packageJson = JSON.parse(
      await readFile(new URL("package.json", packageRoot), "utf8"),
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const declaredNames = Object.keys({
      ...packageJson.dependencies,
      ...packageJson.devDependencies,
    });

    expect(declaredNames).not.toEqual(
      expect.arrayContaining(bannedPackageNames),
    );
  });

  it("imports no protocol, OpenAI, database, or web-framework module", async () => {
    const files = await listTypeScriptFiles(sourceRoot.pathname);
    const sources = await Promise.all(files.map((file) => readFile(file, "utf8")));
    const imports = sources.flatMap((source) =>
      [...source.matchAll(/from\s+["']([^"']+)["']/gu)].flatMap((match) =>
        match[1] === undefined ? [] : [match[1]],
      ),
    );

    expect(imports.filter(isBannedModule)).toEqual([]);
  });
});
