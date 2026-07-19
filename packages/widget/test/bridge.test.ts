import { expect, it } from "vitest";
import { valueAt } from "../src/bridge.js";
it("resolves only declarative data paths", () => {
  expect(valueAt({ hourly: { time: ["10:00"] } }, ["hourly", "time", 0])).toBe(
    "10:00",
  );
  expect(valueAt({}, ["__proto__"])).toBeUndefined();
});
