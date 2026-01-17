import { http } from "./http";
import type { ApiOk } from "./types";

export type Todo = {
  id: string;
  title: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateTodoInput = {
  title: string;
};

export type UpdateTodoInput = {
  title?: string;
  completed?: boolean;
};

export const todoApi = {
  list() {
    return http.get<ApiOk<Todo[]>>("/todos");
  },

  getById(id: string) {
    return http.get<ApiOk<Todo>>(`/todos/${id}`);
  },

  create(input: CreateTodoInput) {
    return http.post<ApiOk<Todo>>("/todos", input);
  },

  update(id: string, input: UpdateTodoInput) {
    return http.patch<ApiOk<Todo>>(`/todos/${id}`, input);
  },

  delete(id: string) {
    return http.delete<void>(`/todos/${id}`);
  },
};

