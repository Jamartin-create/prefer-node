import cors from "cors";

function parseCorsOrigins(envValue: string | undefined) {
  if (!envValue) return [];
  return envValue
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const corsOrigins = parseCorsOrigins(process.env.CORS_ORIGINS);

const corsOptions: cors.CorsOptions = {
  /**
   * 当请求携带 credentials（withCredentials / credentials: "include"）时，
   * 不能返回 Access-Control-Allow-Origin: *，必须按白名单回显具体 origin。
   */
  origin(origin, callback) {
    // 非浏览器场景（curl / Postman）通常没有 Origin，直接放行
    if (!origin) return callback(null, true);

    // 未配置时给一个开发默认值，避免本地联调踩坑
    const allowList =
      corsOrigins.length > 0
        ? corsOrigins
        : ["http://localhost:8081", "http://localhost:5173"];

    if (allowList.includes(origin)) return callback(null, true);
    return callback(new Error(`CORS blocked origin: ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "x-token",
    "x-frontend-version",
  ],
  exposedHeaders: ["x-token"],
  preflightContinue: false,
  optionsSuccessStatus: 204,
  maxAge: 3600,
};

export default cors(corsOptions);

