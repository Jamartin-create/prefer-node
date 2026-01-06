import { z } from "zod";
import { ApiError } from "@/errors/ApiError";

/**
 * 将 zod 错误转换为 ApiError
 */
export function handleZodError(error: z.ZodError): ApiError {
  const firstError = error.issues[0];
  const path = firstError.path.join(".");
  const message = firstError.message;

  // 根据错误类型确定错误码
  let code = "VALIDATION_ERROR";
  if (firstError.code === z.ZodIssueCode.invalid_type) {
    code = "INVALID_TYPE";
  } else if (firstError.code === z.ZodIssueCode.too_small) {
    code = "INVALID_LENGTH";
  } else if (firstError.code === z.ZodIssueCode.too_big) {
    code = "INVALID_LENGTH";
  }

  return new ApiError({
    statusCode: 400,
    code,
    message: path ? `${path}: ${message}` : message,
    details: error.issues,
  });
}

/**
 * 验证并解析数据，如果验证失败则抛出 ApiError
 */
export function validate<T>(schema: z.ZodSchema<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw handleZodError(result.error);
  }
  return result.data;
}

/**
 * 验证请求参数（params）
 */
export function validateParams<T>(schema: z.ZodSchema<T>, params: unknown): T {
  return validate(schema, params);
}

/**
 * 验证请求体（body）
 */
export function validateBody<T>(schema: z.ZodSchema<T>, body: unknown): T {
  return validate(schema, body);
}

/**
 * 验证查询参数（query）
 */
export function validateQuery<T>(schema: z.ZodSchema<T>, query: unknown): T {
  return validate(schema, query);
}

/**
 * 验证 header 值
 */
export function validateHeader<T>(schema: z.ZodSchema<T>, value: unknown): T {
  return validate(schema, value);
}

