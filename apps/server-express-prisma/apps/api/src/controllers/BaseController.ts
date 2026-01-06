import type { Request } from "express";

export type PaginationParams = {
  page: number;
  pageSize: number;
};

export class BaseController {
  protected parseIntQuery(value: unknown, fallback: number) {
    if (typeof value === "string" && value.trim() !== "") {
      const n = Number(value);
      if (Number.isFinite(n)) return Math.floor(n);
    }
    return fallback;
  }

  protected parsePagination(
    req: Request,
    opts?: { defaultPageSize?: number; maxPageSize?: number }
  ): PaginationParams {
    const page = this.parseIntQuery(req.query.page, 1);
    const pageSize = this.parseIntQuery(
      req.query.pageSize,
      opts?.defaultPageSize ?? 50
    );
    const maxPageSize = opts?.maxPageSize ?? 200;

    return {
      page: Math.max(1, page),
      pageSize: Math.min(maxPageSize, Math.max(1, pageSize)),
    };
  }

  protected parseBooleanQuery(value: unknown): boolean | undefined {
    if (typeof value !== "string") return undefined;
    if (value === "true") return true;
    if (value === "false") return false;
    return undefined;
  }
}
