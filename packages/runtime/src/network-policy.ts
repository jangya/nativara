import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

import { runtimeFail } from "./errors.js";

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export type AddressResolver = (hostname: string) => Promise<ResolvedAddress[]>;

const blockedIpv4 = new BlockList();
const blockedIpv6 = new BlockList();

for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blockedIpv4.addSubnet(network, prefix, "ipv4");
}

for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["::ffff:0:0", 96],
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001:2::", 48],
  ["2001:10::", 28],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blockedIpv6.addSubnet(network, prefix, "ipv6");
}

export const systemAddressResolver: AddressResolver = async (hostname) => {
  const addresses = await lookup(hostname, { all: true });
  return addresses.map((entry) => {
    if (entry.family !== 4 && entry.family !== 6) {
      return runtimeFail("NETWORK_POLICY_VIOLATION", "DNS returned an unsupported address family.");
    }
    return { address: entry.address, family: entry.family };
  });
};

function isBlocked(address: ResolvedAddress): boolean {
  if (isIP(address.address) !== address.family) {
    return true;
  }
  return address.family === 4
    ? blockedIpv4.check(address.address, "ipv4")
    : blockedIpv6.check(address.address, "ipv6");
}

export async function resolvePublicTarget(
  hostname: string,
  resolve: AddressResolver = systemAddressResolver,
): Promise<ResolvedAddress> {
  let addresses: ResolvedAddress[];
  try {
    addresses = await resolve(hostname);
  } catch {
    return runtimeFail("NETWORK_POLICY_VIOLATION", "The upstream hostname could not be resolved safely.");
  }
  if (addresses.length === 0 || addresses.some(isBlocked)) {
    return runtimeFail(
      "NETWORK_POLICY_VIOLATION",
      "The upstream hostname does not resolve exclusively to public addresses.",
    );
  }
  return addresses[0]!;
}
