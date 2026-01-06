import { paginationSchema, paginationMetaSchema } from "@/schemas/shared";
import z from "zod";

export class BaseService {
  protected normalizeKeyword(value?: string) {
    const v = (value ?? "").trim();
    return v.length > 0 ? v : undefined;
  }

  protected getPrismaErrorCode(e: unknown): string | undefined {
    if (!e || typeof e !== "object") return undefined;
    if (!("code" in e)) return undefined;
    const code = (e as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }

  protected getPagination(
    query: z.infer<typeof paginationSchema>,
    opts?: { maxPageSize?: number }
  ) {
    const page = Math.max(1, Math.floor(query.page));
    const maxPageSize = opts?.maxPageSize ?? 200;
    const pageSize = Math.min(
      maxPageSize,
      Math.max(1, Math.floor(query.pageSize))
    );
    const skip = (page - 1) * pageSize;
    const take = pageSize;
    return { page, pageSize, skip, take };
  }

  protected async paginate<T>(args: {
    page: number;
    pageSize: number;
    maxPageSize?: number;
    count: () => Promise<number>;
    findMany: (skip: number, take: number) => Promise<T[]>;
  }): Promise<{
    items: T[];
    meta: z.infer<typeof paginationMetaSchema>;
  }> {
    const { page, pageSize, skip, take } = this.getPagination(
      { page: args.page, pageSize: args.pageSize },
      { maxPageSize: args.maxPageSize }
    );

    const [total, items] = await Promise.all([
      args.count(),
      args.findMany(skip, take),
    ]);

    return { items, meta: { page, pageSize, total } };
  }
}

