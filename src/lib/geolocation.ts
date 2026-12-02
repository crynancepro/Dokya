export const HIGH_ACCURACY_GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15000,
  maximumAge: 0
};

export interface ReverseGeocodedPlace {
  neighborhood: string;
  road: string;
  city: string;
  address: string;
  displayName: string;
}

export type GpsPermissionState = 'checking' | 'prompt' | 'granted' | 'denied' | 'unsupported';
export type GeolocationErrorCode =
  | 'PERMISSION_DENIED'
  | 'POSITION_UNAVAILABLE'
  | 'TIMEOUT'
  | 'UNSUPPORTED';
export type ClientPlatform = 'ios' | 'android' | 'desktop';

export function detectClientPlatform(): ClientPlatform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ) {
    return 'ios';
  }
  if (/Android/i.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function buildGoogleMapsSearchLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

export async function queryGeolocationPermissionState(): Promise<GpsPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return 'unsupported';
  }
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return 'prompt';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'geolocation' as PermissionName
    });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
    return 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function reverseGeocodeNominatim(
  lat: number,
  lng: number
): Promise<ReverseGeocodedPlace> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
    String(lat)
  )}&lon=${encodeURIComponent(String(lng))}&zoom=18&addressdetails=1`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'Accept-Language': 'fr,en;q=0.8'
    }
  });

  if (!response.ok) {
    throw new Error(`Nominatim HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    display_name?: string;
    address?: Record<string, string | undefined>;
  };

  const addr = data?.address || {};
  const neighborhood = String(
    addr.suburb ||
      addr.neighbourhood ||
      addr.quarter ||
      addr.city_district ||
      addr.residential ||
      addr.village ||
      addr.town ||
      addr.city ||
      ''
  ).trim();

  const road = String(
    addr.road || addr.pedestrian || addr.residential || addr.path || addr.footway || ''
  ).trim();

  const houseNumber = String(addr.house_number || '').trim();
  const city = String(
    addr.city || addr.town || addr.village || addr.municipality || addr.state || ''
  ).trim();

  const streetPart = [road, houseNumber].filter(Boolean).join(' ').trim();
  const rawParts = [streetPart, neighborhood, city].filter(Boolean);
  const uniqueParts: string[] = [];
  for (const part of rawParts) {
    if (!uniqueParts.some((existing) => existing.toLowerCase() === part.toLowerCase())) {
      uniqueParts.push(part);
    }
  }

  const composedAddress =
    uniqueParts.join(', ') ||
    String(data?.display_name || '')
      .split(',')
      .slice(0, 3)
      .join(',')
      .trim() ||
    `Position GPS (${lat.toFixed(5)}, ${lng.toFixed(5)})`;

  return {
    neighborhood: neighborhood || city || 'Position détectée',
    road,
    city,
    address: composedAddress,
    displayName: String(data?.display_name || composedAddress)
  };
}
