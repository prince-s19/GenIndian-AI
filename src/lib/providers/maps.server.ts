import type { MapsProvider, PlaceResult } from "./types";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_maps";

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const radius = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * radius * Math.asin(Math.sqrt(a)) * 10) / 10;
}

class GoogleMapsProvider implements MapsProvider {
  readonly name = "google-maps" as const;

  async findNearbyServiceCentres(
    latitude: number,
    longitude: number,
    query: string,
  ): Promise<PlaceResult[]> {
    const response = await fetch(`${GATEWAY_URL}/places/v1/places:searchText`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
        "X-Connection-Api-Key": process.env["GOOGLE_MAPS_API_KEY"]!,
        "Content-Type": "application/json",
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri",
      },
      body: JSON.stringify({
        textQuery: query,
        maxResultCount: 8,
        locationBias: {
          circle: { center: { latitude, longitude }, radius: 25000 },
        },
      }),
    });

    if (response.status === 403) {
      const details: Array<{ reason?: string }> =
        ((await response.json().catch(() => ({}))) as { error?: { details?: Array<{ reason?: string }> } })
          ?.error?.details ?? [];
      const reason = details.find((detail) => detail.reason)?.reason;
      if (reason === "API_KEY_HTTP_REFERRER_BLOCKED") {
        throw new Error(
          'Google Maps server key is referrer-restricted. In Google Cloud Console, set the server key\'s application restrictions to "None" or "IP addresses".',
        );
      }
      if (reason === "API_KEY_SERVICE_BLOCKED") {
        throw new Error(
          "Google Maps server key does not allow the Places API. Add it to the key's allowed-APIs list.",
        );
      }
      throw new Error("Google Maps request was denied (403). Check the server key's restrictions.");
    }
    if (!response.ok) {
      throw new Error(
        `Google Maps request failed [${response.status}]: ${(await response.text()).slice(0, 400)}`,
      );
    }

    const data = (await response.json()) as {
      places?: Array<{
        id: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude: number; longitude: number };
        googleMapsUri?: string;
      }>;
    };

    return (data.places ?? [])
      .filter((place) => place.location)
      .map((place) => ({
        placeId: place.id,
        name: place.displayName?.text ?? "Service centre",
        address: place.formattedAddress ?? "UNKNOWN",
        latitude: place.location!.latitude,
        longitude: place.location!.longitude,
        distanceKm: haversineKm(latitude, longitude, place.location!.latitude, place.location!.longitude),
        googleMapsUri:
          place.googleMapsUri ?? `https://www.google.com/maps/place/?q=place_id:${place.id}`,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }
}

class MockMapsProvider implements MapsProvider {
  readonly name = "mock" as const;

  async findNearbyServiceCentres(latitude: number, longitude: number): Promise<PlaceResult[]> {
    return [
      {
        placeId: "demo-csc-1",
        name: "Common Service Centre (DEMO DATA)",
        address: "Block office road, near the bus stand",
        latitude: latitude + 0.01,
        longitude: longitude + 0.01,
        distanceKm: 1.4,
        googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
      },
      {
        placeId: "demo-csc-2",
        name: "Taluk Office Help Desk (DEMO DATA)",
        address: "Taluk office, main road",
        latitude: latitude - 0.02,
        longitude: longitude + 0.015,
        distanceKm: 3.2,
        googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
      },
    ];
  }
}

export function resolveMapsProvider(): MapsProvider {
  if (process.env["LOVABLE_API_KEY"] && process.env["GOOGLE_MAPS_API_KEY"]) {
    return new GoogleMapsProvider();
  }
  return new MockMapsProvider();
}

/**
 * Finds e-Sevai Maiyam / CSC centres by place name (district or state) when the
 * browser did not share coordinates — used for automatic Telegram delivery.
 */
export async function findCentresByArea(area: string): Promise<PlaceResult[]> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const mapsKey = process.env["GOOGLE_MAPS_API_KEY"];
  if (!lovableKey || !mapsKey) return [];

  const response = await fetch(`${GATEWAY_URL}/places/v1/places:searchText`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": mapsKey,
      "Content-Type": "application/json",
      "X-Goog-FieldMask":
        "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri",
    },
    body: JSON.stringify({
      textQuery: `CSC e-Sevai Maiyam common service centre in ${area}`,
      maxResultCount: 5,
    }),
  });
  if (!response.ok) return [];

  const data = (await response.json()) as {
    places?: Array<{
      id: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude: number; longitude: number };
      googleMapsUri?: string;
    }>;
  };
  return (data.places ?? []).map((place) => ({
    placeId: place.id,
    name: place.displayName?.text ?? "Service centre",
    address: place.formattedAddress ?? "UNKNOWN",
    latitude: place.location?.latitude ?? 0,
    longitude: place.location?.longitude ?? 0,
    distanceKm: 0,
    googleMapsUri:
      place.googleMapsUri ?? `https://www.google.com/maps/place/?q=place_id:${place.id}`,
  }));
}