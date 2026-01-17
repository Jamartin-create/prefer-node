export type ApiOk<T> = {
  data: T;
};

export type ApiList<T> =
  | {
      data: T[];
      meta: { page: number; pageSize: number; total: number };
    }
  | {
      data: T[];
    };

