import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { z } from "zod";

export const config = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  AI_URL: z.url({ protocol: /^https?$/ }),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
});
export function createApp(
  database: () => Promise<unknown>,
  ai: () => Promise<unknown>,
  routes?: express.Router,
) {
  const app = express();
  app.use(helmet());
  app.get("/api/health", async (_req, res) => {
    const [db, python] = await Promise.allSettled([database(), ai()]);
    const data = {
      api: true,
      database: db.status === "fulfilled",
      ai: python.status === "fulfilled",
    };
    const ok = data.database && data.ai;
    res
      .status(ok ? 200 : 503)
      .json({ ok, data, error: ok ? null : "A dependency is unavailable" });
  });
  if (routes) app.use("/api", routes);
  app.use((_req, res) => {
    res.status(404).json({ ok: false, data: null, error: "Route not found" });
  });
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    const status =
      error instanceof z.ZodError
        ? 400
        : error.code === "P2002"
          ? 409
          : error.code === "P2025"
            ? 404
            : error.name === "MulterError"
              ? 413
              : error.status || 500;
    const message =
      error instanceof z.ZodError
        ? error.issues.map((i) => i.path.join(".") + " " + i.message).join(", ")
        : error.public
          ? error.message
          : status === 409
            ? "Duplicate record"
            : status === 404
              ? "Record not found"
              : status === 413
                ? "Upload limit exceeded"
                : status === 400
                  ? "Invalid request"
                  : "Service error";
    console.error(error.name, status);
    res.status(status).json({ ok: false, data: null, error: message });
  };
  app.use(errors);
  return app;
}
