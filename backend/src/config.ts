import dotenv from "dotenv";

dotenv.config();

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
  squareEnvironment: (process.env.SQUARE_ENVIRONMENT ?? "sandbox") as
    | "sandbox"
    | "production",
};

export function getSquareAccessToken(): string {
  const token = process.env.SQUARE_ACCESS_TOKEN?.trim();
  if (!token || token === "your_sandbox_access_token") {
    throw new ConfigError(
      "SQUARE_ACCESS_TOKEN is not set. Copy backend/.env.example to backend/.env and paste your Square sandbox access token from developer.squareup.com.",
    );
  }
  return token;
}
