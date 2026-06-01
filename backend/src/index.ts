import cors from "cors";
import express from "express";
import { config, ConfigError } from "./config.js";
import { apiRouter } from "./routes/api.js";

const app = express();

app.use(
  cors({
    origin: config.corsOrigin,
  }),
);
app.use(express.json());

app.get("/health", (_req, res) => {
  const hasToken = Boolean(
    process.env.SQUARE_ACCESS_TOKEN?.trim() &&
      process.env.SQUARE_ACCESS_TOKEN !== "your_sandbox_access_token",
  );
  res.json({ ok: true, squareConfigured: hasToken });
});

app.use("/api", apiRouter);

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(err);
    if (err instanceof ConfigError) {
      res.status(503).json({ error: err.message });
      return;
    }
    const message =
      err instanceof Error ? err.message : "Unexpected server error";
    res.status(500).json({ error: message });
  },
);

app.listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
  const hasToken = Boolean(
    process.env.SQUARE_ACCESS_TOKEN?.trim() &&
      process.env.SQUARE_ACCESS_TOKEN !== "your_sandbox_access_token",
  );
  if (!hasToken) {
    console.warn(
      "\n⚠  SQUARE_ACCESS_TOKEN missing — copy backend/.env.example to backend/.env\n",
    );
  }
});
