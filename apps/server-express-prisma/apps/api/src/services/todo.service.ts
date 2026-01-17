import { prisma } from "~plugin/prisma";
import { ApiError } from "@/errors/ApiError";
import { BaseService } from "./BaseService";
import { CreateTodoInput, UpdateTodoInput } from "@/schemas/todo";

export class TodoService extends BaseService {
  async list() {
    return prisma.todo.findMany({
      orderBy: { createdAt: "desc" },
    });
  }

  async getById(id: string) {
    const todo = await prisma.todo.findUnique({
      where: { id },
    });

    if (!todo) {
      throw new ApiError({
        statusCode: 404,
        code: "TODO_NOT_FOUND",
        message: "Todo 不存在",
      });
    }

    return todo;
  }

  async create(input: CreateTodoInput) {
    return prisma.todo.create({
      data: {
        title: input.title,
      },
    });
  }

  async update(id: string, input: UpdateTodoInput) {
    await this.getById(id); // 确保存在

    return prisma.todo.update({
      where: { id },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.completed !== undefined && { completed: input.completed }),
      },
    });
  }

  async delete(id: string) {
    await this.getById(id); // 确保存在

    await prisma.todo.delete({
      where: { id },
    });
  }
}

export const todoService = new TodoService();

