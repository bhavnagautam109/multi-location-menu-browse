import { SquareClient, SquareEnvironment } from "square";
import { config, getSquareAccessToken } from "../config.js";

let squareClient: SquareClient | null = null;

/** Lazy init so the HTTP server can start and return a clear 503 if .env is missing. */
export function getSquareClient(): SquareClient {
  if (!squareClient) {
    squareClient = new SquareClient({
      token: getSquareAccessToken(),
      environment:
        config.squareEnvironment === "production"
          ? SquareEnvironment.Production
          : SquareEnvironment.Sandbox,
    });
  }
  return squareClient;
}

export function getLocationsApi() {
  return getSquareClient().locations;
}

export function getCatalogApi() {
  return getSquareClient().catalog;
}
