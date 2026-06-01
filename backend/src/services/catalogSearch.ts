import type {
  CatalogObject,
  CatalogObjectType,
  CatalogQuery,
} from "square";
import { getCatalogApi } from "./squareClient.js";

export interface CatalogSearchPage {
  objects: CatalogObject[];
  relatedObjects: CatalogObject[];
  cursor?: string;
}

/**
 * POST /v2/catalog/search — Square's canonical way to list catalog objects.
 * @see https://developer.squareup.com/reference/square/catalog-api/search-catalog-objects
 */
export async function searchCatalogObjects(
  request: {
    objectTypes?: CatalogObjectType[];
    cursor?: string;
    includeRelatedObjects?: boolean;
    query?: CatalogQuery;
    limit?: number;
  } = {},
): Promise<CatalogSearchPage> {
  const response = await getCatalogApi().search({
    objectTypes: request.objectTypes,
    cursor: request.cursor,
    includeRelatedObjects: request.includeRelatedObjects ?? true,
    query: request.query,
    limit: request.limit,
  });

  if (response.errors?.length) {
    const message = response.errors.map((e) => e.detail).join("; ");
    throw new Error(message || "Square POST /v2/catalog/search failed");
  }

  return {
    objects: response.objects ?? [],
    relatedObjects: response.relatedObjects ?? [],
    cursor: response.cursor,
  };
}

/** Paginate through /v2/catalog/search until the cursor is exhausted. */
export async function searchAllCatalogObjects(
  objectTypes: CatalogObjectType[],
): Promise<{ objects: CatalogObject[]; relatedObjects: CatalogObject[] }> {
  const objects: CatalogObject[] = [];
  const relatedById = new Map<string, CatalogObject>();
  let cursor: string | undefined;

  do {
    const page = await searchCatalogObjects({
      objectTypes,
      cursor,
      includeRelatedObjects: true,
    });
    objects.push(...page.objects);
    for (const rel of page.relatedObjects) {
      if (rel.id) relatedById.set(rel.id, rel);
    }
    cursor = page.cursor;
  } while (cursor);

  return { objects, relatedObjects: [...relatedById.values()] };
}

/** Items in a category via set_query on the `categories` attribute (Square docs). */
export async function searchItemsInCategory(
  categoryId: string,
): Promise<CatalogObject[]> {
  const items: CatalogObject[] = [];
  let cursor: string | undefined;

  do {
    const page = await searchCatalogObjects({
      objectTypes: ["ITEM"],
      cursor,
      includeRelatedObjects: true,
      query: {
        setQuery: {
          attributeName: "categories",
          attributeValues: [categoryId],
        },
      },
    });
    items.push(...page.objects.filter((o) => o.type === "ITEM" && !o.isDeleted));
    cursor = page.cursor;
  } while (cursor);

  return items;
}
