import NodeCache from "node-cache";

function parseTtlSeconds(value: unknown, fallback: number) {
  const n =
    typeof value === "string"
      ? Number(value)
      : typeof value === "number"
      ? value
      : NaN;
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.floor(n);
}
