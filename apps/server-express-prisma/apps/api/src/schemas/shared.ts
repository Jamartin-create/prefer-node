import { z } from "zod";

export const paginationSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});

export const paginationMetaSchema = paginationSchema.extend({
  total: z.number().int().min(0),
});

export const idStringSchema = (name = "id") =>
  z.string().trim().min(1, `${name} is required`);

export const nonEmptyStringSchema = (message = "required") =>
  z.string().trim().min(1, message);

export const optionalTrimmedStringSchema = z
  .string()
  .trim()
  .transform((v) => (v.length === 0 ? undefined : v))
  .optional();

export const booleanStringToBooleanSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export function normalizeStringArrayUnique(
  input: string[],
  opts?: { maxItems?: number; maxLen?: number }
) {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    const v = typeof raw === "string" ? raw.trim() : "";
    if (!v) continue;
    if (opts?.maxLen && v.length > opts.maxLen) continue;
    if (seen.has(v)) continue;
    seen.add(v);
    out.push(v);
    if (opts?.maxItems && out.length >= opts.maxItems) break;
  }
  return out;
}

export function uniqueTrimmedStringArraySchema(opts?: {
  minItems?: number;
  maxItems?: number;
  maxLen?: number;
  minMessage?: string;
}) {
  return z
    .array(z.string())
    .transform((arr) => normalizeStringArrayUnique(arr, opts))
    .refine(
      (arr) => (opts?.minItems ? arr.length >= opts.minItems : true),
      opts?.minMessage ?? "array is required"
    );
}

export function nullableTrimmedStringSchema(max: number) {
  return z
    .union([z.string().trim().max(max), z.null()])
    .transform((val) => {
      if (val === null) return null;
      return val.length === 0 ? null : val;
    })
    .optional();
}

