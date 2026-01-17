import type { RequestHandler } from "express";

/**
 * 兼容 Express 标准 RequestHandler（允许返回 void 或 Promise）。
 * 将异常统一转发给 errorHandler。
 */
export function asyncHandler(fn: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

