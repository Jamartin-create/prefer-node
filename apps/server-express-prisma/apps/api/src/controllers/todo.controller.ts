import type { RequestHandler } from "express";
import { z } from "zod";
import { todoService } from "@/services/todo.service";
import { validateBody, validateParams } from "@/utils/validation";
import { createTodoSchema, updateTodoSchema } from "@/schemas/todo";
import { BaseController } from "./BaseController";
import { idStringSchema } from "@/schemas/shared";

const todoIdParamsSchema = z.object({
  id: idStringSchema(),
});

class TodoController extends BaseController {
  list: RequestHandler = async (req, res) => {
    const todos = await todoService.list();
    res.json({ data: todos });
  };

  getById: RequestHandler = async (req, res) => {
    const { id } = validateParams(todoIdParamsSchema, req.params);
    const todo = await todoService.getById(id);
    res.json({ data: todo });
  };

  create: RequestHandler = async (req, res) => {
    const body = validateBody(createTodoSchema, req.body);
    const todo = await todoService.create(body);
    res.status(201).json({ data: todo });
  };

  update: RequestHandler = async (req, res) => {
    const { id } = validateParams(todoIdParamsSchema, req.params);
    const body = validateBody(updateTodoSchema, req.body);
    const todo = await todoService.update(id, body);
    res.json({ data: todo });
  };

  delete: RequestHandler = async (req, res) => {
    const { id } = validateParams(todoIdParamsSchema, req.params);
    await todoService.delete(id);
    res.status(204).send();
  };
}

export default new TodoController();

