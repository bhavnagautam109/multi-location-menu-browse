import type { CatalogObject, CatalogObjectType } from "square";
import { getLocationsApi } from "./squareClient.js";
import {
  searchAllCatalogObjects,
  searchItemsInCategory,
} from "./catalogSearch.js";
import type {
  LocationSummary,
  MenuCategory,
  MenuItem,
  MenuResponse,
  ModifierList,
  Money,
} from "../types/api.js";
import { isPresentAtLocation } from "../utils/locationPresence.js";
import {
  indexAvailabilityPeriods,
  isWithinAvailabilityWindows,
} from "../utils/availability.js";
import {
  resolveItemCategoryId,
  UNCATEGORIZED_CATEGORY_ID,
  UNCATEGORIZED_CATEGORY_NAME,
} from "../utils/itemCategory.js";

type CatalogItem = Extract<CatalogObject, { type: "ITEM" }>;
type CatalogItemVariation = Extract<CatalogObject, { type: "ITEM_VARIATION" }>;
type CatalogModifier = Extract<CatalogObject, { type: "MODIFIER" }>;
type CatalogModifierList = Extract<CatalogObject, { type: "MODIFIER_LIST" }>;
type CatalogCategory = Extract<CatalogObject, { type: "CATEGORY" }>;
type ModifierListInfo = NonNullable<
  NonNullable<CatalogItem["itemData"]>["modifierListInfo"]
>[number];

const CATALOG_TYPES: CatalogObjectType[] = [
  "ITEM",
  "CATEGORY",
  "MODIFIER_LIST",
  "AVAILABILITY_PERIOD",
  "IMAGE",
];

function toMoney(
  amount?: bigint | null,
  currency?: string | null,
): Money | undefined {
  if (amount === undefined || amount === null || !currency) return undefined;
  return { amount: Number(amount), currency };
}

function pickDefaultVariation(
  item: CatalogItem,
): CatalogItemVariation | undefined {
  const variations = item.itemData?.variations ?? [];
  const isVariation = (v: CatalogObject): v is CatalogItemVariation =>
    v.type === "ITEM_VARIATION";

  for (const v of variations) {
    if (isVariation(v) && !v.isDeleted && v.itemVariationData?.priceMoney) {
      return v;
    }
  }
  for (const v of variations) {
    if (isVariation(v)) return v;
  }
  return undefined;
}

function buildModifierLists(
  modifierListInfo: ModifierListInfo[] | null | undefined,
  modifierListsById: Map<string, CatalogModifierList>,
): ModifierList[] {
  if (!modifierListInfo?.length) return [];

  const built: ModifierList[] = [];

  for (const info of modifierListInfo) {
    const listId = info.modifierListId;
    if (!listId) continue;
    const listObj = modifierListsById.get(listId);
    if (!listObj?.modifierListData) continue;

    const options: ModifierList["options"] = [];
    for (const mod of listObj.modifierListData.modifiers ?? []) {
      if (mod.type !== "MODIFIER" || mod.isDeleted) continue;
      const modifier = mod as CatalogModifier;
      options.push({
        id: modifier.id ?? "",
        name: modifier.modifierData?.name ?? "Option",
        priceMoney: toMoney(
          modifier.modifierData?.priceMoney?.amount,
          modifier.modifierData?.priceMoney?.currency,
        ),
      });
    }

    built.push({
      id: listId,
      name: listObj.modifierListData.name ?? "Customize",
      minSelected: info.minSelectedModifiers ?? undefined,
      maxSelected: info.maxSelectedModifiers ?? undefined,
      options,
    });
  }

  return built;
}

/** Build itemId → categoryId using item fields + /v2/catalog/search set_query per category. */
async function buildItemCategoryMap(
  items: CatalogItem[],
  categoryIds: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();

  for (const item of items) {
    if (!item.id) continue;
    const resolved = resolveItemCategoryId(item);
    if (resolved) map.set(item.id, resolved);
  }

  for (const categoryId of categoryIds) {
    const inCategory = await searchItemsInCategory(categoryId);
    for (const item of inCategory) {
      if (item.id) map.set(item.id, categoryId);
    }
  }

  return map;
}

export async function getActiveLocations(): Promise<LocationSummary[]> {
  const response = await getLocationsApi().list();
  if (response.errors?.length) {
    throw new Error(
      response.errors.map((e) => e.detail).join("; ") ||
        "Failed to load locations",
    );
  }

  return (response.locations ?? [])
    .filter((loc) => loc.status === "ACTIVE" && loc.id)
    .map((loc) => ({
      id: loc.id!,
      name: loc.name ?? "Location",
      timezone: loc.timezone ?? "America/New_York",
      addressLine: loc.address
        ? [loc.address.addressLine1, loc.address.locality]
            .filter(Boolean)
            .join(", ")
        : undefined,
    }));
}

export async function getMenuForLocation(
  locationId: string,
): Promise<MenuResponse> {
  const locations = await getActiveLocations();
  const location = locations.find((l) => l.id === locationId);
  if (!location) {
    throw new Error("Location not found");
  }

  const { objects, relatedObjects } =
    await searchAllCatalogObjects(CATALOG_TYPES);
  const allObjects = [...objects, ...relatedObjects];
  const periodsById = indexAvailabilityPeriods(allObjects);

  const categoriesById = new Map<string, CatalogCategory>();
  const modifierListsById = new Map<string, CatalogModifierList>();
  const imageUrlById = new Map<string, string>();
  const itemsById = new Map<string, CatalogItem>();

  for (const obj of allObjects) {
    if (obj.type === "CATEGORY" && obj.id && !obj.isDeleted) {
      categoriesById.set(obj.id, obj);
    }
    if (obj.type === "MODIFIER_LIST" && obj.id) {
      modifierListsById.set(obj.id, obj);
    }
    if (obj.type === "IMAGE" && obj.id && obj.imageData?.url) {
      imageUrlById.set(obj.id, obj.imageData.url);
    }
    if (obj.type === "ITEM" && obj.id && !obj.isDeleted) {
      itemsById.set(obj.id, obj);
    }
  }

  const categoryIds = [...categoriesById.keys()];
  const itemCategoryMap = await buildItemCategoryMap(
    [...itemsById.values()],
    categoryIds,
  );

  const itemsByCategory = new Map<string, MenuItem[]>();
  let scheduleFilteredCount = 0;

  for (const itemObj of itemsById.values()) {
    if (!itemObj.id) continue;

    if (
      !isPresentAtLocation(
        itemObj.presentAtAllLocations,
        itemObj.presentAtLocationIds,
        itemObj.absentAtLocationIds,
        locationId,
      )
    ) {
      continue;
    }

    const variation = pickDefaultVariation(itemObj);
    const variationId = variation?.id;
    if (!variationId || !variation) continue;

    if (
      !isPresentAtLocation(
        variation.presentAtAllLocations,
        variation.presentAtLocationIds,
        variation.absentAtLocationIds,
        locationId,
      )
    ) {
      continue;
    }

    const categoryId =
      itemCategoryMap.get(itemObj.id) ?? UNCATEGORIZED_CATEGORY_ID;
    const isUncategorized = categoryId === UNCATEGORIZED_CATEGORY_ID;
    const categoryObj = isUncategorized
      ? null
      : categoriesById.get(categoryId);

    if (!isUncategorized) {
      if (!categoryObj || categoryObj.isDeleted) continue;

      if (
        !isPresentAtLocation(
          categoryObj.presentAtAllLocations,
          categoryObj.presentAtLocationIds,
          categoryObj.absentAtLocationIds,
          locationId,
        )
      ) {
        continue;
      }

      const categoryPeriodIds =
        categoryObj.categoryData?.availabilityPeriodIds ?? [];
      const categorySchedule = isWithinAvailabilityWindows(
        categoryPeriodIds,
        periodsById,
        location.timezone,
      );

      if (!categorySchedule.orderable) {
        scheduleFilteredCount += 1;
        continue;
      }
    }

    const imageId = itemObj.itemData?.imageIds?.[0];
    const menuItem: MenuItem = {
      id: itemObj.id,
      variationId,
      name: itemObj.itemData?.name ?? "Item",
      description: itemObj.itemData?.description ?? undefined,
      imageUrl: imageId ? imageUrlById.get(imageId) : undefined,
      priceMoney: toMoney(
        variation.itemVariationData?.priceMoney?.amount,
        variation.itemVariationData?.priceMoney?.currency,
      ),
      categoryId,
      orderableNow: true,
      modifierLists: buildModifierLists(
        itemObj.itemData?.modifierListInfo,
        modifierListsById,
      ),
    };

    const list = itemsByCategory.get(categoryId) ?? [];
    list.push(menuItem);
    itemsByCategory.set(categoryId, list);
  }

  const categories: MenuCategory[] = [];

  for (const [categoryId, items] of itemsByCategory) {
    if (categoryId === UNCATEGORIZED_CATEGORY_ID) {
      categories.push({
        id: categoryId,
        name: UNCATEGORIZED_CATEGORY_NAME,
        orderableNow: true,
        items: items.sort((a, b) => a.name.localeCompare(b.name)),
      });
      continue;
    }

    const categoryObj = categoriesById.get(categoryId);
    if (!categoryObj) continue;

    const periodIds =
      categoryObj.categoryData?.availabilityPeriodIds ?? undefined;
    const schedule = isWithinAvailabilityWindows(
      periodIds,
      periodsById,
      location.timezone,
    );

    categories.push({
      id: categoryId,
      name: categoryObj.categoryData?.name ?? "Other",
      orderableNow: schedule.orderable,
      items: items.sort((a, b) => a.name.localeCompare(b.name)),
    });
  }

  categories.sort((a, b) => {
    if (a.id === UNCATEGORIZED_CATEGORY_ID) return 1;
    if (b.id === UNCATEGORIZED_CATEGORY_ID) return -1;
    return a.name.localeCompare(b.name);
  });

  return {
    location,
    categories,
    scheduleFilteredCount,
  };
}

export async function getItemDetail(
  locationId: string,
  itemId: string,
): Promise<MenuItem | null> {
  const menu = await getMenuForLocation(locationId);
  for (const category of menu.categories) {
    const item = category.items.find((i) => i.id === itemId);
    if (item) return item;
  }
  return null;
}
