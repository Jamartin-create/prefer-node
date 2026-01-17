import { z } from "zod";
import { nonEmptyStringSchema } from "./shared";

export const createTodoSchema = z.object({
  title: nonEmptyStringSchema("标题不能为空"),
});

export const updateTodoSchema = z.object({
  title: nonEmptyStringSchema("标题不能为空").optional(),
  completed: z.boolean().optional(),
});

export type CreateTodoInput = z.infer<typeof createTodoSchema>;
export type UpdateTodoInput = z.infer<typeof updateTodoSchema>;

