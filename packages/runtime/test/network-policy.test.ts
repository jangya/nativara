import { describe, expect, it } from "vitest";

import {
  resolvePublicTarget,
  RuntimeError,
  type AddressResolver,
} from "../src/index.js";

function resolver(...addresses: Array<{ address: string; family: 4 | 6 }>): AddressResolver {
  return async () => addresses;
}

describe("resolvePublicTarget", () => {
  it.each([
    ["127.0.0.1", 4],
    ["10.0.0.7", 4],
    ["169.254.169.254", 4],
    ["192.168.1.4", 4],
    ["::1", 6],
    ["fc00::1", 6],
    ["fe80::1", 6],
  ] as const)("rejects non-public address %s", async (address, family) => {
    await expect(
      resolvePublicTarget("api.example", resolver({ address, family })),
    ).rejects.toBeInstanceOf(RuntimeError);
  });

  it("rejects the entire hostname when any DNS answer is non-public", async () => {
    await expect(
      resolvePublicTarget(
        "api.example",
        resolver(
          { address: "93.184.216.34", family: 4 },
          { address: "127.0.0.1", family: 4 },
        ),
      ),
    ).rejects.toMatchObject({ code: "NETWORK_POLICY_VIOLATION" });
  });

  it("returns one pinned public address for the HTTPS connection", async () => {
    await expect(
      resolvePublicTarget(
        "api-v4.example",
        resolver({ address: "93.184.216.34", family: 4 }),
      ),
    ).resolves.toEqual({ address: "93.184.216.34", family: 4 });
    await expect(
      resolvePublicTarget(
        "api-v6.example",
        resolver({
          address: "2606:2800:220:1:248:1893:25c8:1946",
          family: 6,
        }),
      ),
    ).resolves.toEqual({
      address: "2606:2800:220:1:248:1893:25c8:1946",
      family: 6,
    });
    await expect(
      resolvePublicTarget(
        "api.example",
        resolver(
          { address: "93.184.216.34", family: 4 },
          { address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 },
        ),
      ),
    ).resolves.toEqual({ address: "93.184.216.34", family: 4 });
  });

  it("fails closed when DNS returns no addresses", async () => {
    await expect(
      resolvePublicTarget("api.example", resolver()),
    ).rejects.toMatchObject({ code: "NETWORK_POLICY_VIOLATION" });
  });
});
