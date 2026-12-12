export const googleMapsBrowserKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? '';

export const googleImportPath = '/dashboard/clubes/google';

export function isGooglePlaceId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,512}$/.test(value);
}

export function googlePlaceUrl(placeId: string, query: string) {
  const params = new URLSearchParams({ api: '1', query, query_place_id: placeId });
  return `https://www.google.com/maps/search/?${params}`;
}
