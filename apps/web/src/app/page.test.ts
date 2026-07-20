import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const pageSource = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");

describe("dashboard refresh", () => {
  it("does not continuously poll the dashboard API", () => {
    expect(pageSource).not.toContain("window.setInterval");
  });
});
