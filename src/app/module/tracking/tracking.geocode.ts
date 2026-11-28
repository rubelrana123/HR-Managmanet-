/**
 * Street names for timeline stops, from OpenStreetMap's Nominatim service.
 * Usage policy: at most 1 request per second, an identifying User-Agent, and cache results.
 * https://operations.osmfoundation.org/policies/nominatim/
 */
import { prisma } from "../../lib/prisma";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse";
const USER_AGENT = process.env.GEOCODER_USER_AGENT || "RootTOP-HR/1.0";
const MIN_GAP_MS = 1100;
const TIMEOUT_MS = 5000;

export interface Place {
    name: string;
    address: string | null;
}

/** ~11 m grid cell: nearby stops share one lookup. */
export const placeKey = (lat: number, lng: number) => `${lat.toFixed(4)},${lng.toFixed(4)}`;

// one request at a time, spaced out (process-wide)
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

const throttled = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(async () => {
        const wait = lastRequestAt + MIN_GAP_MS - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        lastRequestAt = Date.now();
        return task();
    });
    queue = run.catch(() => undefined);
    return run;
}

interface NominatimResult {
    name?: string;
    display_name?: string;
    address?: Record<string, string>;
}

const toPlace = (r: NominatimResult): Place | null => {
    const a = r.address ?? {};
    const area = a.suburb || a.neighbourhood || a.quarter || a.city_district;
    const city = a.city || a.town || a.village || a.county;
    const name = r.name || a.amenity || a.shop || a.building || a.road || area || city;
    if (!name) return null;
    const address = [a.house_number && a.road ? `${a.house_number} ${a.road}` : a.road, area, city, a.postcode]
        .filter((part, i, all) => part && part !== name && all.indexOf(part) === i)
        .join(", ");
    return { name, address: address || null };
}

const fetchPlace = async (lat: number, lng: number): Promise<Place | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        const url = `${NOMINATIM_URL}?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`;
        const res = await fetch(url, {
            headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" },
            signal: controller.signal,
        });
        if (!res.ok) return null;
        return toPlace((await res.json()) as NominatimResult);
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Names for many stops. Cached cells are answered from the database; at most `maxLookups`
 * new cells are looked up per call (1/s), the rest come back null and fill in on a later load.
 */
export const lookupPlaces = async (coords: { lat: number; lng: number }[], maxLookups = 8): Promise<(Place | null)[]> => {
    const keys = coords.map((c) => placeKey(c.lat, c.lng));
    const cached = await prisma.placeCache.findMany({ where: { key: { in: [...new Set(keys)] } } });
    const byKey = new Map<string, Place>(cached.map((c) => [c.key, { name: c.name, address: c.address }]));

    let lookups = 0;
    for (let i = 0; i < coords.length; i++) {
        const key = keys[i];
        if (byKey.has(key) || lookups >= maxLookups) continue;
        lookups++;
        const place = await throttled(() => fetchPlace(coords[i].lat, coords[i].lng));
        if (place) {
            byKey.set(key, place);
            await prisma.placeCache.upsert({
                where: { key },
                create: { key, name: place.name, address: place.address },
                update: { name: place.name, address: place.address },
            });
        }
    }

    return keys.map((k) => byKey.get(k) ?? null);
}
