import express from "express";
import "dotenv/config";
import cors from "~plugin/cors";

import { errorHandler } from "./middleware/errorHandler";
import { notFound } from "./middleware/notFound";
import routes from "./routes";

const app = express();

app.use(cors);
app.options("*", cors);

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.use(routes);
app.use(notFound);
app.use(errorHandler);

const port = Number(process.env.PORT ?? 3000);

// 启动服务；路由按 MVC 分层（routes -> controller -> service）。
app.listen(port, () => {
  console.log(`[api] listening on http://localhost:${port}`);
});
