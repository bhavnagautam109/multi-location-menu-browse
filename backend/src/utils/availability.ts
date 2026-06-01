import type { CatalogObject } from "square";

const DAY_MAP: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

/** Local wall-clock in IANA timezone — avoids shipping luxon for a take-home. */
function getLocalParts(timezone: string, date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);

  const dayKey = weekday.slice(0, 3).toUpperCase();
  const dayOfWeek = DAY_MAP[dayKey] ?? date.getDay();
  const minutesSinceMidnight = hour * 60 + minute;

  return { dayOfWeek, minutesSinceMidnight };
}

function parseTimeToMinutes(time?: string): number | null {
  if (!time) return null;
  const parts = time.split(":").map(Number);
  const h = parts[0];
  const m = parts[1];
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) {
    return null;
  }
  return h * 60 + m;
}

type AvailabilityPeriod = {
  dayOfWeek?: string;
  startLocalTime?: string;
  endLocalTime?: string;
};

/**
 * Category-linked AVAILABILITY_PERIOD objects gate when a category (and its items)
 * should appear orderable. No periods linked => always available.
 */
export function isWithinAvailabilityWindows(
  periodIds: string[] | undefined,
  periodsById: Map<string, AvailabilityPeriod>,
  timezone: string,
  now = new Date(),
): { orderable: boolean; reason?: string } {
  if (!periodIds?.length) {
    return { orderable: true };
  }

  const { dayOfWeek, minutesSinceMidnight } = getLocalParts(timezone, now);

  for (const id of periodIds) {
    const period = periodsById.get(id);
    if (!period) continue;

    const periodDay = period.dayOfWeek
      ? (DAY_MAP[period.dayOfWeek] ?? null)
      : null;
    if (periodDay !== null && periodDay !== dayOfWeek) {
      continue;
    }

    const start = parseTimeToMinutes(period.startLocalTime);
    const end = parseTimeToMinutes(period.endLocalTime);
    if (start === null || end === null) {
      continue;
    }

    // Overnight window (e.g. 22:00–02:00): treat as two ranges.
    const inWindow =
      end > start
        ? minutesSinceMidnight >= start && minutesSinceMidnight < end
        : minutesSinceMidnight >= start || minutesSinceMidnight < end;

    if (inWindow) {
      return { orderable: true };
    }
  }

  return {
    orderable: false,
    reason: "Not available at this time",
  };
}

export function indexAvailabilityPeriods(
  objects: CatalogObject[],
): Map<string, AvailabilityPeriod> {
  const map = new Map<string, AvailabilityPeriod>();
  for (const obj of objects) {
    if (obj.type !== "AVAILABILITY_PERIOD" || !obj.id) continue;
    const data = obj.availabilityPeriodData;
    if (!data) continue;
    map.set(obj.id, {
      dayOfWeek: data.dayOfWeek ?? undefined,
      startLocalTime: data.startLocalTime ?? undefined,
      endLocalTime: data.endLocalTime ?? undefined,
    });
  }
  return map;
}
