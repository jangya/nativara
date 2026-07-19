import { request as httpsRequest } from "node:https";

import { RuntimeError } from "./errors.js";
import type { HttpTransport } from "./execute.js";
import type { ResolvedAddress } from "./network-policy.js";

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | ResolvedAddress[],
  family?: number,
) => void;

export function createPinnedLookup(target: ResolvedAddress) {
  return (
    _hostname: string,
    options: number | { all?: boolean },
    callback: LookupCallback,
  ): void => {
    if (typeof options !== "number" && options.all === true) {
      callback(null, [target]);
      return;
    }
    callback(null, target.address, target.family);
  };
}

export const nodeHttpsTransport: HttpTransport = async (outbound) =>
  new Promise((resolve, reject) => {
    let settled = false;
    const finish = (action: () => void) => {
      if (!settled) {
        settled = true;
        action();
      }
    };
    const request = httpsRequest(
      outbound.url,
      {
        method: outbound.method,
        headers: outbound.headers,
        signal: outbound.signal,
        servername: new URL(outbound.url).hostname,
        lookup: createPinnedLookup(outbound.target),
      },
      (response) => {
        const declaredLength = Number(response.headers["content-length"]);
        if (
          Number.isFinite(declaredLength) &&
          declaredLength > outbound.maxResponseBytes
        ) {
          response.destroy();
          finish(() =>
            reject(
              new RuntimeError(
                "UPSTREAM_RESPONSE_TOO_LARGE",
                "The upstream response exceeded the byte limit.",
              ),
            ),
          );
          return;
        }
        const chunks: Uint8Array[] = [];
        let bytes = 0;
        response.on("data", (chunk: Buffer) => {
          bytes += chunk.byteLength;
          if (bytes > outbound.maxResponseBytes) {
            response.destroy();
            finish(() =>
              reject(
                new RuntimeError(
                  "UPSTREAM_RESPONSE_TOO_LARGE",
                  "The upstream response exceeded the byte limit.",
                ),
              ),
            );
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () =>
          finish(() =>
            resolve({
              status: response.statusCode ?? 0,
              headers: Object.fromEntries(
                Object.entries(response.headers).flatMap(([name, value]) =>
                  value === undefined
                    ? []
                    : [[name, Array.isArray(value) ? value.join(", ") : value]],
                ),
              ),
              body: Buffer.concat(chunks, bytes),
            }),
          ),
        );
        response.on("error", (error) => finish(() => reject(error)));
      },
    );
    request.on("error", (error) => finish(() => reject(error)));
    request.end();
  });
