/**
 * Turns a day of raw GPS points into a Google-Timeline-style list of stops and trips.
 * Pure functions (no database), so the rules are easy to reason about and test.
 */
import { haversineDistance } from "../../utils/geo";

// ───────────── tuning ─────────────

/** Fixes worse than this are too vague for the timeline. */
const MAX_ACCURACY_M = 150;
/** Faster than this between two fixes = a GPS jump, not real movement (180 km/h). */
const TELEPORT_SPEED_MS = 50;
/** A stop: points staying within this radius ... */
const STOP_RADIUS_M = 100;
/** ... for at least this long. */
const STOP_MIN_MS = 5 * 60_000;
/** Trips shorter than this (distance or time) are noise: the two stops become one. */
const MIN_TRIP_M = 150;
const MIN_TRIP_MS = 2 * 60_000;
/** Median speed bands (m/s) for the travel-type guess. */
const WALK_MAX_MS = 2; // 7.2 km/h
const SLOW_VEHICLE_MAX_MS = 6; // 21.6 km/h
/** Walking-speed median but bursts above this = stop-and-go traffic. */
const VEHICLE_BURST_MS = 8;

export type TravelMode = "WALKING" | "SLOW_VEHICLE" | "VEHICLE";

export interface RawPoint {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    recordedAt: Date;
}

export interface StopCluster {
    latitude: number;
    longitude: number;
    arrivedAt: Date;
    leftAt: Date;
    pointCount: number;
}

export interface TripCluster {
    startAt: Date;
    endAt: Date;
    distanceMeters: number;
    mode: TravelMode;
    medianSpeedMs: number;
    path: [number, number][];
}

export type Cluster = ({ kind: "STOP" } & StopCluster) | ({ kind: "TRIP" } & TripCluster);

const dist = (a: RawPoint, b: RawPoint) => haversineDistance(a.latitude, a.longitude, b.latitude, b.longitude);
const ms = (a: RawPoint, b: RawPoint) => b.recordedAt.getTime() - a.recordedAt.getTime();

/** Drop vague fixes, duplicates and GPS jumps. Input must be sorted by time. */
export const cleanPoints = (points: RawPoint[]): RawPoint[] => {
    const out: RawPoint[] = [];
    for (const p of points) {
        if (p.accuracy !== null && p.accuracy > MAX_ACCURACY_M) continue;
        const prev = out[out.length - 1];
        if (prev) {
            const dt = ms(prev, p);
            if (dt <= 0) continue;
            if (dist(prev, p) / (dt / 1000) > TELEPORT_SPEED_MS) continue;
        }
        out.push(p);
    }
    return out;
}

/** Path length, ignoring steps smaller than the fixes' accuracy (GPS jitter). */
export const pathDistance = (points: RawPoint[]) => {
    let total = 0;
    for (let i = 1; i < points.length; i++) {
        const step = dist(points[i - 1], points[i]);
        const noise = Math.max(points[i - 1].accuracy ?? 0, points[i].accuracy ?? 0);
        if (step > noise) total += step;
    }
    return total;
}

const median = (values: number[]) => {
    if (values.length === 0) return 0;
    const s = [...values].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const quantile = (values: number[], q: number) => {
    if (values.length === 0) return 0;
    const s = [...values].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

/** Guess how a trip was made from its speeds. */
export const guessMode = (points: RawPoint[]): { mode: TravelMode; medianSpeedMs: number } => {
    const speeds: number[] = [];
    for (let i = 1; i < points.length; i++) {
        const dt = ms(points[i - 1], points[i]) / 1000;
        if (dt > 0) speeds.push(dist(points[i - 1], points[i]) / dt);
    }
    // a 2-point trip has one speed: use the overall average
    const overall = points.length > 1 ? pathDistance(points) / Math.max(1, ms(points[0], points[points.length - 1]) / 1000) : 0;
    const med = speeds.length >= 3 ? median(speeds) : overall;
    const burst = quantile(speeds, 0.9);

    if (med < WALK_MAX_MS && burst < VEHICLE_BURST_MS) return { mode: "WALKING", medianSpeedMs: med };
    if (med < SLOW_VEHICLE_MAX_MS && burst < VEHICLE_BURST_MS * 1.5) return { mode: "SLOW_VEHICLE", medianSpeedMs: med };
    return { mode: "VEHICLE", medianSpeedMs: med };
}

const centroid = (points: RawPoint[]) => ({
    latitude: points.reduce((s, p) => s + p.latitude, 0) / points.length,
    longitude: points.reduce((s, p) => s + p.longitude, 0) / points.length,
})

/**
 * Stay-point detection: from each anchor, extend while points stay within STOP_RADIUS_M;
 * if the run lasts STOP_MIN_MS it is a stop. A long gap with no movement (phone still,
 * no updates) is covered too, because only distance from the anchor is checked.
 */
const findStops = (points: RawPoint[]) => {
    const stops: { from: number; to: number }[] = [];
    let i = 0;
    while (i < points.length) {
        let j = i + 1;
        while (j < points.length && dist(points[i], points[j]) <= STOP_RADIUS_M) j++;
        if (ms(points[i], points[j - 1]) >= STOP_MIN_MS) {
            stops.push({ from: i, to: j - 1 });
            i = j;
        } else {
            i++;
        }
    }
    return stops;
}

const makeStop = (points: RawPoint[]): { kind: "STOP" } & StopCluster => ({
    kind: "STOP",
    ...centroid(points),
    arrivedAt: points[0].recordedAt,
    leftAt: points[points.length - 1].recordedAt,
    pointCount: points.length,
})

const makeTrip = (points: RawPoint[]): { kind: "TRIP" } & TripCluster => ({
    kind: "TRIP",
    startAt: points[0].recordedAt,
    endAt: points[points.length - 1].recordedAt,
    distanceMeters: Math.round(pathDistance(points)),
    ...guessMode(points),
    path: points.map((p) => [p.latitude, p.longitude] as [number, number]),
})

const bandOf = (speed: number): TravelMode =>
    speed < WALK_MAX_MS ? "WALKING" : speed < SLOW_VEHICLE_MAX_MS ? "SLOW_VEHICLE" : "VEHICLE";

/**
 * Split one movement into legs where the travel type changes (walk to the bus stop, then ride),
 * like Google Timeline. Speeds are smoothed over 5 steps; legs under MIN_TRIP_MS are absorbed.
 */
const splitByMode = (points: RawPoint[]): RawPoint[][] => {
    if (points.length < 6) return [points];

    const speeds: number[] = [];
    for (let i = 1; i < points.length; i++) {
        const dt = ms(points[i - 1], points[i]) / 1000;
        speeds.push(dt > 0 ? dist(points[i - 1], points[i]) / dt : 0);
    }
    const smooth = speeds.map((_, i) => median(speeds.slice(Math.max(0, i - 2), i + 3)));

    // runs of steps in the same speed band: step i goes from point i to point i+1
    let runs: { mode: TravelMode; from: number; to: number }[] = [];
    smooth.forEach((s, i) => {
        const mode = bandOf(s);
        const last = runs[runs.length - 1];
        if (last && last.mode === mode) last.to = i;
        else runs.push({ mode, from: i, to: i });
    });

    const runMs = (r: { from: number; to: number }) => ms(points[r.from], points[r.to + 1]);

    // absorb short runs into the longer neighbour, then join equal neighbours
    let changed = true;
    while (changed && runs.length > 1) {
        changed = false;
        const k = runs.findIndex((r) => runMs(r) < MIN_TRIP_MS);
        if (k >= 0) {
            const prev = runs[k - 1];
            const next = runs[k + 1];
            const into = !prev ? next : !next ? prev : runMs(prev) >= runMs(next) ? prev : next;
            into.from = Math.min(into.from, runs[k].from);
            into.to = Math.max(into.to, runs[k].to);
            runs.splice(k, 1);
            changed = true;
        }
        const joined: typeof runs = [];
        for (const r of runs) {
            const last = joined[joined.length - 1];
            if (last && last.mode === r.mode) last.to = r.to;
            else joined.push({ ...r });
        }
        if (joined.length !== runs.length) changed = true;
        runs = joined;
    }

    return runs.map((r) => points.slice(r.from, r.to + 2));
}

const isNoiseTrip = (t: TripCluster) =>
    t.distanceMeters < MIN_TRIP_M || t.endAt.getTime() - t.startAt.getTime() < MIN_TRIP_MS;

/** Build the ordered stop / trip list for one day of points (sorted by time). */
export const buildTimeline = (input: RawPoint[]): Cluster[] => {
    const points = cleanPoints(input);
    if (points.length === 0) return [];

    const stopRanges = findStops(points);
    const raw: { kind: "STOP" | "TRIP"; pts: RawPoint[] }[] = [];
    let cursor = 0;

    for (const s of stopRanges) {
        // trip from the end of the previous stop (shared boundary point) to the start of this one
        const tripPts = points.slice(Math.max(0, cursor - 1), s.from + 1);
        if (tripPts.length > 1 && !(cursor === 0 && s.from === 0)) raw.push({ kind: "TRIP", pts: tripPts });
        raw.push({ kind: "STOP", pts: points.slice(s.from, s.to + 1) });
        cursor = s.to + 1;
    }
    if (cursor < points.length) {
        const tail = points.slice(Math.max(0, cursor - 1));
        if (tail.length > 1) raw.push({ kind: "TRIP", pts: tail });
        else if (stopRanges.length === 0) raw.push({ kind: "STOP", pts: tail });
    }

    // merge stops separated by a noise trip; drop noise trips at the day's edges
    const merged: typeof raw = [];
    for (let k = 0; k < raw.length; k++) {
        const seg = raw[k];
        if (seg.kind === "TRIP" && isNoiseTrip(makeTrip(seg.pts))) {
            const prev = merged[merged.length - 1];
            const next = raw[k + 1];
            if (prev?.kind === "STOP" && next?.kind === "STOP") {
                prev.pts = [...prev.pts, ...seg.pts, ...next.pts];
                k++; // next stop absorbed
                continue;
            }
            if (prev?.kind === "STOP") {
                prev.pts = [...prev.pts, ...seg.pts];
                continue;
            }
            if (next?.kind === "STOP") {
                next.pts = [...seg.pts, ...next.pts];
                continue;
            }
            // a lone tiny movement with no stops around it: show it as a stop
            merged.push({ kind: "STOP", pts: seg.pts });
            continue;
        }
        merged.push(seg);
    }

    return merged.flatMap((s): Cluster[] => (s.kind === "STOP" ? [makeStop(s.pts)] : splitByMode(s.pts).map(makeTrip)));
}
