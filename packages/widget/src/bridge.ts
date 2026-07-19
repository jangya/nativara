import type { JsonPath } from "@ainative/core";
export type WidgetState = "loading" | "ready" | "error";
export function valueAt(value: unknown, path: JsonPath): unknown {
  let current: unknown = value;
  for (const segment of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = Array.isArray(current)
      ? typeof segment === "number"
        ? current[segment]
        : undefined
      : typeof segment === "string" && Object.hasOwn(current, segment)
        ? (current as Record<string, unknown>)[segment]
        : undefined;
  }
  return current;
}
