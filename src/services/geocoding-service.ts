/**
 * Turns a place on the map into a street address, so moving the pin fills in
 * the address field by itself.
 *
 * It asks Nominatim, the free address service of OpenStreetMap, where the map
 * pictures come from too. It allows about one question a second per person,
 * so the pages only ask when a pin has been placed.
 *
 * It never throws. Without an answer the result is `null`, and the person can
 * still send the report with an address they typed, or with none.
 */

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';

export const geocodingService = {
  async reverseGeocode(lat: number, lng: number): Promise<string | null> {
    try {
      const response = await fetch(
        `${NOMINATIM_BASE}/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        { headers: { Accept: 'application/json' } }
      );
      if (!response.ok) return null;
      const place = (await response.json()) as { display_name?: string };
      return place.display_name ?? null;
    } catch {
      return null;
    }
  },
};
