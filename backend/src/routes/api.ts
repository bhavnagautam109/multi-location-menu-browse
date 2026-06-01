import { Router } from "express";
import type { CatalogObjectType } from "square";
import { searchCatalogObjects } from "../services/catalogSearch.js";
import {
  getActiveLocations,
  getItemDetail,
  getMenuForLocation,
} from "../services/catalogService.js";

export const apiRouter = Router();

/** Proxies Square POST /v2/catalog/search for debugging (token stays server-side). */
apiRouter.get("/catalog/search", async (req, res, next) => {
  try {
    const typesParam = req.query.objectTypes;
    const objectTypes =
      typeof typesParam === "string" && typesParam.length > 0
        ? (typesParam.split(",") as CatalogObjectType[])
        : (["ITEM", "CATEGORY"] as CatalogObjectType[]);

    const result = await searchCatalogObjects({
      objectTypes,
      includeRelatedObjects: true,
      limit: 100,
      cursor: typeof req.query.cursor === "string" ? req.query.cursor : undefined,
    });

    res.json({
      objects: result.objects,
      related_objects: result.relatedObjects,
      cursor: result.cursor,
    });
  } catch (error) {
    next(error);
  }
});

apiRouter.get("/locations", async (_req, res, next) => {
  try {
    const locations = await getActiveLocations();
    res.json({ locations });
  } catch (error) {
    next(error);
  }
});

apiRouter.get("/menu", async (req, res, next) => {
  try {
    const locationId = req.query.locationId;
    if (typeof locationId !== "string" || !locationId) {
      res.status(400).json({ error: "locationId query parameter is required" });
      return;
    }
    const menu = await getMenuForLocation(locationId);
    res.json(menu);
  } catch (error) {
    next(error);
  }
});

apiRouter.get("/items/:itemId", async (req, res, next) => {
  try {
    const locationId = req.query.locationId;
    if (typeof locationId !== "string" || !locationId) {
      res.status(400).json({ error: "locationId query parameter is required" });
      return;
    }
    const item = await getItemDetail(locationId, req.params.itemId);
    if (!item) {
      res.status(404).json({ error: "Item not found at this location" });
      return;
    }
    res.json({ item });
  } catch (error) {
    next(error);
  }
});
