import { expect, it } from "vitest";

import { createPinnedLookup } from "../src/http-transport.js";

it("returns the pinned address in Node's all-address lookup shape", () => {
  const lookup = createPinnedLookup({ address: "93.184.216.34", family: 4 });
  lookup("api.example.com", { all: true }, (error, addresses) => {
    expect(error).toBeNull();
    expect(addresses).toEqual([{ address: "93.184.216.34", family: 4 }]);
  });
});
