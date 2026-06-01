import type { CatalogObject } from "square";

type CatalogItem = Extract<CatalogObject, { type: "ITEM" }>;

export const UNCATEGORIZED_CATEGORY_ID = "__uncategorized__";
export const UNCATEGORIZED_CATEGORY_NAME = "Menu";

/**
 * Square deprecated `category_id` on items; newer catalogs use `categories[]`.
 * Search responses often omit both until items are categorized in Dashboard/API.
 */
export function resolveItemCategoryId(item: CatalogItem): string | null {
  const data = item.itemData;
  if (!data) return null;

  if (data.categoryId) {
    return data.categoryId;
  }

  const fromList = data.categories?.find((c) => c.id)?.id;
  if (fromList) {
    return fromList;
  }

  if (data.reportingCategory?.id) {
    return data.reportingCategory.id;
  }

  return null;
}
