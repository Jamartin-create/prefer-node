import { Router } from "express";
import todoRouter from "@/routes/todo";

const routes = Router();

routes.use("/todos", todoRouter);

export default routes;
