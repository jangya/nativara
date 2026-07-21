import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const layoutSource = readFileSync(new URL("./layout.tsx", import.meta.url), "utf8");
const configSource = readFileSync(new URL("../../next.config.ts", import.meta.url), "utf8");

describe("web security configuration", () => {
  it("does not load third-party analytics from the document shell", () => {
    expect(layoutSource).not.toContain("clarity.ms");
    expect(layoutSource).not.toContain("dangerouslySetInnerHTML");
  });

  it("sets baseline browser security headers", () => {
    expect(configSource).toContain("Content-Security-Policy");
    expect(configSource).toContain("X-Content-Type-Options");
    expect(configSource).toContain("X-Frame-Options");
    expect(configSource).toContain("Strict-Transport-Security");
  });
});
