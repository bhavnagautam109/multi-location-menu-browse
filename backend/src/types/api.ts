/** API shapes consumed by the Next.js client — stable contract at the boundary. */

export interface Money {
  amount: number;
  currency: string;
}

export interface LocationSummary {
  id: string;
  name: string;
  timezone: string;
  addressLine?: string;
}

export interface ModifierOption {
  id: string;
  name: string;
  priceMoney?: Money;
}

export interface ModifierList {
  id: string;
  name: string;
  minSelected?: number;
  maxSelected?: number;
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  variationId: string;
  name: string;
  description?: string;
  imageUrl?: string;
  priceMoney?: Money;
  categoryId: string;
  /** False when category availability window excludes "now" at this location. */
  orderableNow: boolean;
  orderableReason?: string;
  modifierLists: ModifierList[];
}

export interface MenuCategory {
  id: string;
  name: string;
  /** False when the category itself is outside its scheduled hours. */
  orderableNow: boolean;
  items: MenuItem[];
}

export interface MenuResponse {
  location: LocationSummary;
  categories: MenuCategory[];
  /** Items hidden because of schedule — surfaced for transparency in dev; UI may ignore. */
  scheduleFilteredCount: number;
}
