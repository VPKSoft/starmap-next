/**
 * Finding places and their coordinates. Every service here is free and needs no API key:
 *
 * - Place search: the Open-Meteo geocoding API (https://open-meteo.com/en/docs/geocoding-api), based on the
 *   GeoNames database (CC BY 4.0) of all the world's populated places with more than 1000 inhabitants. It answers
 *   in the UI language, gives the elevation and the time zone, and allows searching as the user types.
 * - Reverse geocoding (the name of a point picked on the map or from the device location): OpenStreetMap Nominatim
 *   (https://nominatim.org). Its usage policy allows at most one request per second and no searching as one types,
 *   so it is called only on an explicit user action.
 * - Elevation of a point: the Open-Meteo elevation API (Copernicus DEM), as the map and the device give none.
 * - Time zone of a point: @photostructure/tz-lookup, an offline lookup bundled with the app.
 *
 * Nothing is sent anywhere unless the user searches or picks a place.
 */
import tzLookup from "@photostructure/tz-lookup";
import { getDeviceTimeZone, isValidTimeZone } from "../Astronomy/Zoned.ts";

/** A named place on Earth with its time zone. */
type Place = {
    /** The name shown in the app, e.g. "Mikkeli". */
    name: string;
    /** More about the place, e.g. "South Savo, Finland". */
    description?: string;
    latitude: number;
    longitude: number;
    /** The elevation above sea level in meters. */
    elevation?: number;
    /** The IANA time zone, e.g. "Europe/Helsinki". */
    timeZone: string;
};

/** The default place: Mikkeli, Finland, as in the original SunMoonCalendar. */
const defaultPlace: Place = {
    name: "Mikkeli",
    description: "Etelä-Savo, Suomi",
    latitude: 61.68857,
    longitude: 27.27227,
    elevation: 84,
    timeZone: "Europe/Helsinki",
};

type OpenMeteoResult = {
    id: number;
    name: string;
    latitude: number;
    longitude: number;
    elevation?: number;
    timezone?: string;
    country?: string;
    admin1?: string;
    admin2?: string;
    population?: number;
};

type NominatimResult = {
    name?: string;
    display_name?: string;
    address?: Record<string, string | undefined>;
};

/** Gets the time zone of a point from the offline time zone map, or the device's time zone if that fails. */
const getTimeZoneAt = (latitude: number, longitude: number) => {
    try {
        const zone = tzLookup(latitude, longitude);
        return isValidTimeZone(zone) ? zone : getDeviceTimeZone();
    } catch {
        return getDeviceTimeZone();
    }
};

/** Gets a value indicating whether the coordinates are valid. */
const isValidCoordinate = (latitude: number, longitude: number) =>
    Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;

/**
 * Searches places by name.
 * @param query The name or the beginning of it (at least two characters).
 * @param language The language of the names (a two-letter code).
 * @param signal Cancels the request.
 */
const searchPlaces = async (query: string, language: string, signal?: AbortSignal): Promise<Place[]> => {
    const name = query.trim();
    if (name.length < 2) {
        return [];
    }
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.searchParams.set("name", name);
    url.searchParams.set("count", "10");
    url.searchParams.set("language", language);
    url.searchParams.set("format", "json");
    const response = await fetch(url, { signal });
    if (!response.ok) {
        throw new Error(`Place search failed: HTTP ${response.status}`);
    }
    const data = (await response.json()) as { results?: OpenMeteoResult[] };
    return (data.results ?? []).map(r => ({
        name: r.name,
        description: [r.admin2 !== r.name ? r.admin2 : undefined, r.admin1, r.country]
            .filter((part, index, all) => part && all.indexOf(part) === index)
            .join(", "),
        latitude: r.latitude,
        longitude: r.longitude,
        elevation: r.elevation,
        timeZone: r.timezone && isValidTimeZone(r.timezone) ? r.timezone : getTimeZoneAt(r.latitude, r.longitude),
    }));
};

/**
 * Gets the name of the place at the coordinates (the town or the municipality) from OpenStreetMap Nominatim.
 * Falls back to the coordinates as the name when the service fails or knows no name.
 */
const reverseGeocode = async (
    latitude: number,
    longitude: number,
    language: string,
    signal?: AbortSignal
): Promise<Place> => {
    const place: Place = {
        name: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
        latitude,
        longitude,
        timeZone: getTimeZoneAt(latitude, longitude),
    };
    try {
        const url = new URL("https://nominatim.openstreetmap.org/reverse");
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("lat", latitude.toFixed(5));
        url.searchParams.set("lon", longitude.toFixed(5));
        url.searchParams.set("zoom", "10");
        url.searchParams.set("accept-language", language);
        const response = await fetch(url, { signal });
        if (!response.ok) {
            return place;
        }
        const data = (await response.json()) as NominatimResult;
        const a = data.address ?? {};
        const name = a.city ?? a.town ?? a.village ?? a.municipality ?? a.hamlet ?? a.county ?? data.name;
        if (name) {
            place.name = name;
            place.description = [a.county !== name ? a.county : undefined, a.state, a.country]
                .filter(Boolean)
                .join(", ");
        }
    } catch (error) {
        if (signal?.aborted) {
            throw error;
        }
    }
    return place;
};

/**
 * Gets the elevation above sea level of a point in meters from the Open-Meteo elevation API (Copernicus DEM, 90 m
 * resolution), or `undefined` if the service fails.
 */
const getElevation = async (latitude: number, longitude: number, signal?: AbortSignal) => {
    try {
        const url = new URL("https://api.open-meteo.com/v1/elevation");
        url.searchParams.set("latitude", latitude.toFixed(5));
        url.searchParams.set("longitude", longitude.toFixed(5));
        const response = await fetch(url, { signal });
        if (!response.ok) {
            return undefined;
        }
        const data = (await response.json()) as { elevation?: number[] };
        const value = data.elevation?.[0];
        return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : undefined;
    } catch {
        return undefined;
    }
};

/** Gets the device's location from the browser (asks the user for the permission). */
const getDeviceLocation = () =>
    new Promise<{ latitude: number; longitude: number; elevation?: number }>((resolve, reject) => {
        if (!("geolocation" in navigator)) {
            reject(new Error("Geolocation is not supported."));
            return;
        }
        navigator.geolocation.getCurrentPosition(
            position =>
                resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude,
                    elevation: position.coords.altitude ?? undefined,
                }),
            error => reject(new Error(error.message)),
            { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 }
        );
    });

export type { Place };
export {
    defaultPlace,
    getDeviceLocation,
    getElevation,
    getTimeZoneAt,
    isValidCoordinate,
    reverseGeocode,
    searchPlaces,
};
