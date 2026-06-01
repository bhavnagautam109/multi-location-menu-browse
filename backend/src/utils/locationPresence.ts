/**
 * Square defaults present_at_all_locations to true when omitted.
 * We mirror that so location-only items behave like the Dashboard.
 */
export function isPresentAtLocation(
  presentAtAllLocations: boolean | undefined,
  presentAtLocationIds: string[] | undefined,
  absentAtLocationIds: string[] | undefined,
  locationId: string,
): boolean {
  const atAll = presentAtAllLocations ?? true;
  const presentIds = presentAtLocationIds ?? [];
  const absentIds = absentAtLocationIds ?? [];

  if (absentIds.includes(locationId)) {
    return false;
  }
  if (atAll) {
    return true;
  }
  return presentIds.includes(locationId);
}
