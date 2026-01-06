import { Router } from "express";
import todoController from "@/controllers/todo.controller";
import { asyncHandler } from "@/utils/asyncHandler";

const router = Router();

router.get("/", asyncHandler(todoController.list));
router.get("/:id", asyncHandler(todoController.getById));
router.post("/", asyncHandler(todoController.create));
router.patch("/:id", asyncHandler(todoController.update));
router.delete("/:id", asyncHandler(todoController.delete));

export default router;

