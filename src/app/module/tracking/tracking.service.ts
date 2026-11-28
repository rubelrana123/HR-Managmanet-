import status from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import { AttendanceApprovalStatus, PunchType, VisitStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { employeeAccess } from "../../utils/employeeAccess";
import { haversineDistance } from "../../utils/geo";
import { IN_SERVICE_STATUSES } from "../attendance/attendance.engine";
import { lookupPlaces } from "./tracking.geocode";
import { IHistoryQuery, ILiveQuery, IPingPayload } from "./tracking.interface";
import { Cluster, TravelMode, buildTimeline, pathDistance } from "./tracking.timeline";

/** How often the app should send a point while the employee is checked in. */
const PING_INTERVAL_SECONDS = 30;
/** A check-in older than this without a check-out no longer counts as "on duty". */
const SHIFT_MAX_HOURS = 20;
/** Live map: positions older than this are shown as last-known, not live. */
const LIVE_STALE_MINUTES = 10;
/** Live map only looks this far back for a last position. */
const LIVE_LOOKBACK_DAYS = 7;
const HISTORY_MAX_DAYS = 7;
const HISTORY_MAX_POINTS = 5000;
/** Device fixes worse than this are too vague to plot. */
const MAX_ACCURACY_METERS = 1000;

const HOUR_MS = 3_600_000;
const COUNTED_PUNCH_STATUSES = [AttendanceApprovalStatus.APPROVED, AttendanceApprovalStatus.PENDING];

const employeeBrief = {
    id: true,
    employeeCode: true,
    firstName: true,
    lastName: true,
    profilePhoto: true,
    mobileNumber: true,
    isTrackingEnabled: true,
    branch: { select: { id: true, name: true, timeZone: true } },
    company: { select: { timeZone: true } },
    department: { select: { id: true, name: true } },
    designation: { select: { id: true, name: true } },
} as const;

/** Latest IN / OUT punch per employee within the shift window. */
const latestPunches = async (employeeIds: string[], since: Date) => {
    if (employeeIds.length === 0) return new Map<string, Awaited<ReturnType<typeof prisma.attendancePunch.findFirst>>>();

    const punches = await prisma.attendancePunch.findMany({
        where: { employeeId: { in: employeeIds }, punchTime: { gte: since }, status: { in: COUNTED_PUNCH_STATUSES } },
        distinct: ["employeeId"],
        orderBy: [{ employeeId: "asc" }, { punchTime: "desc" }],
    })

    return new Map(punches.map((p) => [p.employeeId, p]));
}

/** On duty = the latest counted punch in the last SHIFT_MAX_HOURS is a check-in. */
const isOnDuty = async (employeeId: string) => {
    const latest = (await latestPunches([employeeId], new Date(Date.now() - SHIFT_MAX_HOURS * HOUR_MS))).get(employeeId);
    return latest?.punchType === PunchType.IN;
}

const nearestZone = (
    hotspots: { id: string; name: string; latitude: number; longitude: number; approvalRadius: number }[],
    latitude: number,
    longitude: number,
) => {
    const nearest = hotspots
        .map((h) => ({ hotspot: h, distance: haversineDistance(latitude, longitude, h.latitude, h.longitude) }))
        .sort((a, b) => a.distance - b.distance)[0];

    if (!nearest) return null;

    return {
        hotspotId: nearest.hotspot.id,
        hotspotName: nearest.hotspot.name,
        distanceMeters: Math.round(nearest.distance),
        inside: nearest.distance <= nearest.hotspot.approvalRadius,
    };
}

// ───────────── employee (mobile app) ─────────────

/** Whether the app should be sending points right now. */
const getMyStatus = async (user: IRequestUser) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const onDuty = employee.isTrackingEnabled ? await isOnDuty(employee.id) : false;

    return {
        isTrackingEnabled: employee.isTrackingEnabled,
        active: employee.isTrackingEnabled && onDuty,
        intervalSeconds: PING_INTERVAL_SECONDS,
    };
}

/**
 * Store GPS points. Points are kept only while the employee is checked in and tracking is
 * enabled for them, so the app can never record someone off duty.
 */
const ping = async (user: IRequestUser, payload: IPingPayload) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);

    if (!employee.isTrackingEnabled) {
        return { accepted: 0, isTrackingEnabled: false, active: false, intervalSeconds: PING_INTERVAL_SECONDS };
    }

    if (!(await isOnDuty(employee.id))) {
        return { accepted: 0, isTrackingEnabled: true, active: false, intervalSeconds: PING_INTERVAL_SECONDS };
    }

    const now = Date.now();
    const oldest = now - SHIFT_MAX_HOURS * HOUR_MS;

    const rows = payload.points
        .map((p) => ({ ...p, recordedAt: p.recordedAt ? new Date(p.recordedAt) : new Date(now) }))
        // drop clock-skewed, ancient or very inaccurate fixes
        .filter((p) => p.recordedAt.getTime() <= now + 2 * 60_000 && p.recordedAt.getTime() >= oldest)
        .filter((p) => p.accuracy === undefined || p.accuracy <= MAX_ACCURACY_METERS)
        .map((p) => ({
            latitude: p.latitude,
            longitude: p.longitude,
            accuracy: p.accuracy,
            speed: p.speed,
            heading: p.heading,
            recordedAt: p.recordedAt,
            companyId: employee.companyId,
            employeeId: employee.id,
        }));

    if (rows.length > 0) {
        await prisma.locationPing.createMany({ data: rows });
    }

    return { accepted: rows.length, isTrackingEnabled: true, active: true, intervalSeconds: PING_INTERVAL_SECONDS };
}

// ───────────── admin / supervisor ─────────────

/** Tracking.docx "Last Location": every employee in scope with their latest known position. */
const getLive = async (user: IRequestUser, query: ILiveQuery) => {
    const employees = await prisma.employee.findMany({
        where: {
            ...employeeAccess.employeeScope(user, query.companyId),
            isDeleted: false,
            jobStatus: { in: IN_SERVICE_STATUSES },
            ...(query.branchId && { branchId: query.branchId }),
            ...(query.departmentId && { departmentId: query.departmentId }),
        },
        select: { ...employeeBrief, companyId: true },
        orderBy: { firstName: "asc" },
    })

    const ids = employees.map((e) => e.id);
    const now = Date.now();
    const lookback = new Date(now - LIVE_LOOKBACK_DAYS * 24 * HOUR_MS);

    const [pings, punches, hotspots] = await Promise.all([
        ids.length
            ? prisma.locationPing.findMany({
                where: { employeeId: { in: ids }, recordedAt: { gte: lookback } },
                distinct: ["employeeId"],
                orderBy: [{ employeeId: "asc" }, { recordedAt: "desc" }],
            })
            : [],
        latestPunches(ids, lookback),
        prisma.hotspot.findMany({
            where: { companyId: { in: [...new Set(employees.map((e) => e.companyId))] }, isActive: true, isDeleted: false },
            select: { id: true, name: true, latitude: true, longitude: true, approvalRadius: true, address: true, branchId: true, companyId: true },
            orderBy: { name: "asc" },
        }),
    ]);

    const pingByEmployee = new Map(pings.map((p) => [p.employeeId, p]));
    const ongoingVisits = ids.length
        ? await prisma.fieldVisit.findMany({
            where: { employeeId: { in: ids }, status: VisitStatus.ONGOING },
            select: { id: true, employeeId: true, clientName: true, purpose: true, startedAt: true, startAddress: true },
        })
        : [];
    const visitByEmployee = new Map(ongoingVisits.map((v) => [v.employeeId, v]));
    const counts = { total: employees.length, onDuty: 0, live: 0, insideZone: 0, outsideZone: 0, noLocation: 0 };

    const data = employees.map(({ companyId, ...employee }) => {
        const lastPing = pingByEmployee.get(employee.id);
        const lastPunch = punches.get(employee.id) ?? null;
        const onDuty = lastPunch?.punchType === PunchType.IN && now - lastPunch.punchTime.getTime() <= SHIFT_MAX_HOURS * HOUR_MS;

        // the newer of the last GPS ping and the last punch location
        const candidates = [
            lastPing && { latitude: lastPing.latitude, longitude: lastPing.longitude, accuracy: lastPing.accuracy, at: lastPing.recordedAt, source: "PING" as const },
            lastPunch?.latitude != null && lastPunch.longitude != null
                && { latitude: lastPunch.latitude, longitude: lastPunch.longitude, accuracy: null, at: lastPunch.punchTime, source: lastPunch.punchType === PunchType.IN ? "CHECK_IN" as const : "CHECK_OUT" as const },
        ].filter(Boolean) as { latitude: number; longitude: number; accuracy: number | null; at: Date; source: "PING" | "CHECK_IN" | "CHECK_OUT" }[];

        const position = candidates.sort((a, b) => b.at.getTime() - a.at.getTime())[0] ?? null;
        const companyHotspots = hotspots.filter((h) => h.companyId === companyId);
        const zone = position ? nearestZone(companyHotspots, position.latitude, position.longitude) : null;
        const isLive = Boolean(onDuty && position && now - position.at.getTime() <= LIVE_STALE_MINUTES * 60_000);

        if (onDuty) counts.onDuty++;
        if (isLive) counts.live++;
        if (!position) counts.noLocation++;
        else if (onDuty && zone?.inside) counts.insideZone++;
        else if (onDuty) counts.outsideZone++;

        return {
            employee,
            onDuty,
            isLive,
            checkedInAt: onDuty ? lastPunch!.punchTime : null,
            lastPunch: lastPunch && { type: lastPunch.punchType, at: lastPunch.punchTime, status: lastPunch.status, address: lastPunch.address },
            position: position && { ...position, at: position.at.toISOString() },
            zone,
            // field visit in progress (client / site)
            visit: visitByEmployee.get(employee.id) ?? null,
        };
    })

    return {
        generatedAt: new Date(now).toISOString(),
        staleAfterMinutes: LIVE_STALE_MINUTES,
        counts,
        hotspots,
        data,
    };
}

type DayEmployee = NonNullable<Awaited<ReturnType<typeof findEmployee>>>;

const findEmployee = (where: Prisma.EmployeeWhereInput) =>
    prisma.employee.findFirst({
        where: { ...where, isDeleted: false },
        select: { ...employeeBrief, companyId: true },
    })

/** Employee the user may monitor (manager: company, supervisor: direct reports). */
const findManagedEmployee = async (user: IRequestUser, employeeId: string) => {
    const employee = await findEmployee({ id: employeeId, ...employeeAccess.employeeScope(user) });
    if (!employee) {
        throw new AppError(status.NOT_FOUND, "Employee not found");
    }
    return employee;
}

/** Time range for a query: one local day (branch time zone, default today) or an explicit ISO range. */
const resolveRange = (employee: DayEmployee, query: IHistoryQuery) => {
    const timeZone = dateTimeUtils.timeZoneOf(employee);
    let from: Date;
    let to: Date;
    let date: string | null = null;

    if (query.from || query.to) {
        to = query.to ? new Date(query.to) : new Date();
        from = query.from ? new Date(query.from) : new Date(to.getTime() - 24 * HOUR_MS);
    } else {
        date = query.date ?? dateTimeUtils.todayIn(timeZone);
        if (!dateTimeUtils.isValidDate(date)) {
            throw new AppError(status.BAD_REQUEST, "date must be YYYY-MM-DD");
        }
        from = dateTimeUtils.zonedTimeToUtc(date, "00:00", timeZone);
        to = dateTimeUtils.zonedTimeToUtc(dateTimeUtils.addDays(date, 1), "00:00", timeZone);
    }

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
        throw new AppError(status.BAD_REQUEST, "from / to must be ISO date-times");
    }
    if (from >= to) {
        throw new AppError(status.BAD_REQUEST, "from must be before to");
    }
    if (to.getTime() - from.getTime() > HISTORY_MAX_DAYS * 24 * HOUR_MS) {
        throw new AppError(status.BAD_REQUEST, `The range can be at most ${HISTORY_MAX_DAYS} days`);
    }

    return { from, to, timeZone, date };
}

/** Points, punches and office zones of one employee in a range. */
const loadRange = (employee: DayEmployee, from: Date, to: Date) =>
    Promise.all([
        prisma.locationPing.findMany({
            where: { employeeId: employee.id, recordedAt: { gte: from, lt: to } },
            select: { latitude: true, longitude: true, accuracy: true, speed: true, recordedAt: true },
            orderBy: { recordedAt: "asc" },
            take: HISTORY_MAX_POINTS,
        }),
        prisma.attendancePunch.findMany({
            where: { employeeId: employee.id, punchTime: { gte: from, lt: to } },
            select: { id: true, punchType: true, punchTime: true, status: true, latitude: true, longitude: true, address: true, distanceMeters: true, hotspot: { select: { id: true, name: true } } },
            orderBy: { punchTime: "asc" },
        }),
        prisma.hotspot.findMany({
            where: { companyId: employee.companyId, isActive: true, isDeleted: false },
            select: { id: true, name: true, latitude: true, longitude: true, approvalRadius: true, address: true, branchId: true },
        }),
    ]);

/** Tracking.docx "Tracking History" (plotting / runtime): one employee's route for a time range. */
const getHistory = async (user: IRequestUser, employeeId: string, query: IHistoryQuery) => {
    const employee = await findManagedEmployee(user, employeeId);
    const { from, to, timeZone } = resolveRange(employee, query);
    const [points, punches, hotspots] = await loadRange(employee, from, to);

    return {
        employee,
        from: from.toISOString(),
        to: to.toISOString(),
        timeZone,
        summary: {
            points: points.length,
            truncated: points.length === HISTORY_MAX_POINTS,
            distanceMeters: Math.round(pathDistance(points)),
            firstAt: points[0]?.recordedAt ?? null,
            lastAt: points[points.length - 1]?.recordedAt ?? null,
        },
        points,
        punches,
        hotspots,
    };
}

// ───────────── timeline (Google-Timeline style) ─────────────

/** A check-in / check-out this close (time) to a stop belongs to it. */
const PUNCH_ATTACH_MS = 3 * 60_000;
/** A check-in address names a stop this close to it. */
const PUNCH_ADDRESS_M = 150;

type DayPunch = Awaited<ReturnType<typeof loadRange>>[1][number];

const punchBrief = (p: DayPunch) => ({
    id: p.id,
    type: p.punchType,
    at: p.punchTime.toISOString(),
    status: p.status,
    address: p.address,
    hotspotName: p.hotspot?.name ?? null,
});

const minutesBetween = (a: Date, b: Date) => Math.max(0, Math.round((b.getTime() - a.getTime()) / 60_000));

/** Stops and trips for one local day, with place names and check-ins attached. */
const buildDay = async (employee: DayEmployee, query: IHistoryQuery) => {
    const range = resolveRange(employee, { date: query.date });
    const [[points, punches, hotspots], visits] = await Promise.all([
        loadRange(employee, range.from, range.to),
        prisma.fieldVisit.findMany({
            where: {
                employeeId: employee.id,
                startedAt: { lt: range.to },
                OR: [{ endedAt: null }, { endedAt: { gte: range.from } }],
            },
            orderBy: { startedAt: "asc" },
        }),
    ]);

    // check-in / check-out and visit start / end locations are real fixes too
    const input = [
        ...points.map((p) => ({ latitude: p.latitude, longitude: p.longitude, accuracy: p.accuracy, recordedAt: p.recordedAt })),
        ...visits.flatMap((v) => [
            { latitude: v.startLatitude, longitude: v.startLongitude, accuracy: null, recordedAt: v.startedAt },
            ...(v.endedAt && v.endLatitude != null && v.endLongitude != null
                ? [{ latitude: v.endLatitude, longitude: v.endLongitude, accuracy: null, recordedAt: v.endedAt }]
                : []),
        ]),
        ...punches
            .filter((p) => p.latitude != null && p.longitude != null && p.status !== AttendanceApprovalStatus.REJECTED)
            .map((p) => ({ latitude: p.latitude!, longitude: p.longitude!, accuracy: null, recordedAt: p.punchTime })),
    ].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());

    const clusters = buildTimeline(input);

    // attach each punch to the stop (or trip) it happened in; otherwise it becomes a short stop
    const attached = new Map<number, DayPunch[]>();
    const loose: DayPunch[] = [];
    for (const p of punches) {
        const t = p.punchTime.getTime();
        const index = clusters.findIndex((c) =>
            c.kind === "STOP"
                ? t >= c.arrivedAt.getTime() - PUNCH_ATTACH_MS && t <= c.leftAt.getTime() + PUNCH_ATTACH_MS
                : t >= c.startAt.getTime() && t <= c.endAt.getTime());
        if (index >= 0) attached.set(index, [...(attached.get(index) ?? []), p]);
        else loose.push(p);
    }

    const stopIndexes = clusters.map((c, i) => (c.kind === "STOP" ? i : -1)).filter((i) => i >= 0);
    const stopCoords = stopIndexes.map((i) => {
        const c = clusters[i] as Extract<Cluster, { kind: "STOP" }>;
        return { lat: c.latitude, lng: c.longitude };
    });

    // names: office zone > nearby check-in address > OpenStreetMap
    const zoneFor = (lat: number, lng: number) => {
        const z = nearestZone(hotspots, lat, lng);
        return z?.inside ? hotspots.find((h) => h.id === z.hotspotId) ?? null : null;
    };
    const punchAddressNear = (lat: number, lng: number) =>
        punches.find((p) => p.address && p.latitude != null && p.longitude != null
            && haversineDistance(lat, lng, p.latitude, p.longitude) <= PUNCH_ADDRESS_M)?.address ?? null;

    const needLookup = stopCoords.map((c) => !zoneFor(c.lat, c.lng) && !punchAddressNear(c.lat, c.lng));
    const looked = await lookupPlaces(stopCoords.filter((_, i) => needLookup[i]));
    let lookedIndex = 0;

    const placeFor = (lat: number, lng: number, lookup: boolean): { name: string; address: string | null; source: "ZONE" | "PUNCH" | "MAP" | "NONE"; hotspotId: string | null } => {
        const zone = zoneFor(lat, lng);
        if (zone) return { name: zone.name, address: zone.address, source: "ZONE", hotspotId: zone.id };
        const addr = punchAddressNear(lat, lng);
        if (addr) {
            const [first, ...rest] = addr.split(", ");
            return { name: first, address: rest.join(", ") || null, source: "PUNCH", hotspotId: null };
        }
        const found = lookup ? looked[lookedIndex++] : null;
        if (found) return { name: found.name, address: found.address, source: "MAP", hotspotId: null };
        return { name: "Unnamed place", address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, source: "NONE", hotspotId: null };
    };

    // the field visit that overlaps a stop the most (5 min tolerance for GPS timing)
    const visitDuring = (from: Date, to: Date) => {
        let best: (typeof visits)[number] | null = null;
        let bestOverlap = 0;
        for (const v of visits) {
            const start = v.startedAt.getTime() - 5 * 60_000;
            const end = (v.endedAt ?? new Date()).getTime() + 5 * 60_000;
            const overlap = Math.min(end, to.getTime()) - Math.max(start, from.getTime());
            if (overlap > bestOverlap) {
                best = v;
                bestOverlap = overlap;
            }
        }
        return best && { id: best.id, clientName: best.clientName, purpose: best.purpose, status: best.status, startedAt: best.startedAt.toISOString(), endedAt: best.endedAt?.toISOString() ?? null };
    };

    let stopNo = 0;
    const segments: TimelineSegment[] = clusters.map((c, i) => {
        const own = (attached.get(i) ?? []).map(punchBrief);
        if (c.kind === "STOP") {
            const needs = needLookup[stopNo++];
            return {
                kind: "STOP",
                id: `stop-${c.arrivedAt.getTime()}`,
                latitude: c.latitude,
                longitude: c.longitude,
                arrivedAt: c.arrivedAt.toISOString(),
                leftAt: c.leftAt.toISOString(),
                durationMinutes: minutesBetween(c.arrivedAt, c.leftAt),
                place: placeFor(c.latitude, c.longitude, needs),
                punches: own,
                visit: visitDuring(c.arrivedAt, c.leftAt),
            };
        }
        return {
            kind: "TRIP",
            id: `trip-${c.startAt.getTime()}`,
            mode: c.mode,
            startAt: c.startAt.toISOString(),
            endAt: c.endAt.toISOString(),
            durationMinutes: minutesBetween(c.startAt, c.endAt),
            distanceMeters: c.distanceMeters,
            avgSpeedKmh: Math.round((c.distanceMeters / Math.max(60, (c.endAt.getTime() - c.startAt.getTime()) / 1000)) * 3.6),
            path: c.path,
            punches: own,
        };
    });

    // punches with no location fix nearby in time (e.g. app closed): show them as moments
    for (const p of loose) {
        const lat = p.latitude;
        const lng = p.longitude;
        segments.push({
            kind: "STOP",
            id: `punch-${p.id}`,
            latitude: lat ?? null,
            longitude: lng ?? null,
            arrivedAt: p.punchTime.toISOString(),
            leftAt: p.punchTime.toISOString(),
            durationMinutes: 0,
            place: lat != null && lng != null
                ? placeFor(lat, lng, false)
                : { name: p.hotspot?.name ?? "Unknown place", address: null, source: "NONE", hotspotId: p.hotspot?.id ?? null },
            punches: [punchBrief(p)],
            visit: null,
        });
    }
    segments.sort((a, b) => Date.parse(a.kind === "STOP" ? a.arrivedAt : a.startAt) - Date.parse(b.kind === "STOP" ? b.arrivedAt : b.startAt));

    const byMode: Record<TravelMode, { distanceMeters: number; minutes: number; trips: number }> = {
        WALKING: { distanceMeters: 0, minutes: 0, trips: 0 },
        SLOW_VEHICLE: { distanceMeters: 0, minutes: 0, trips: 0 },
        VEHICLE: { distanceMeters: 0, minutes: 0, trips: 0 },
    };
    let zoneMinutes = 0;
    let stops = 0;
    for (const s of segments) {
        if (s.kind === "TRIP") {
            byMode[s.mode].distanceMeters += s.distanceMeters;
            byMode[s.mode].minutes += s.durationMinutes;
            byMode[s.mode].trips++;
        } else {
            stops++;
            if (s.place.source === "ZONE") zoneMinutes += s.durationMinutes;
        }
    }

    return {
        employee,
        date: range.date,
        timeZone: range.timeZone,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        summary: {
            points: points.length,
            stops,
            trips: segments.length - stops,
            distanceMeters: Object.values(byMode).reduce((n, m) => n + m.distanceMeters, 0),
            zoneMinutes,
            byMode,
            firstAt: points[0]?.recordedAt ?? null,
            lastAt: points[points.length - 1]?.recordedAt ?? null,
        },
        segments,
        visits,
        hotspots,
    };
}

type TimelineSegment =
    | {
        kind: "STOP";
        id: string;
        latitude: number | null;
        longitude: number | null;
        arrivedAt: string;
        leftAt: string;
        durationMinutes: number;
        place: { name: string; address: string | null; source: "ZONE" | "PUNCH" | "MAP" | "NONE"; hotspotId: string | null };
        punches: ReturnType<typeof punchBrief>[];
        visit: { id: string; clientName: string; purpose: string | null; status: string; startedAt: string; endedAt: string | null } | null;
    }
    | {
        kind: "TRIP";
        id: string;
        mode: TravelMode;
        startAt: string;
        endAt: string;
        durationMinutes: number;
        distanceMeters: number;
        avgSpeedKmh: number;
        path: [number, number][];
        punches: ReturnType<typeof punchBrief>[];
    };

/** Manager / supervisor: an employee's timeline for a local day. */
const getTimeline = async (user: IRequestUser, employeeId: string, query: IHistoryQuery) =>
    buildDay(await findManagedEmployee(user, employeeId), query);

/** Employee: their own timeline (like Google Timeline). */
const getMyTimeline = async (user: IRequestUser, query: IHistoryQuery) => {
    const me = await employeeAccess.getEmployeeOfUser(user);
    const employee = await findEmployee({ id: me.id });
    return buildDay(employee!, query);
}

/** Tracking.docx "Tracking Enabled Employee": turn tracking on or off for one employee. */
const setTracking = async (user: IRequestUser, employeeId: string, isTrackingEnabled: boolean) => {
    const employee = await prisma.employee.findFirst({
        where: { id: employeeId, ...employeeAccess.employeeScope(user), isDeleted: false },
        select: { id: true },
    })

    if (!employee) {
        throw new AppError(status.NOT_FOUND, "Employee not found");
    }

    return prisma.employee.update({
        where: { id: employeeId },
        data: { isTrackingEnabled },
        select: { id: true, isTrackingEnabled: true },
    })
}

export const TrackingService = {
    isOnDuty,
    getMyStatus,
    ping,
    getLive,
    getHistory,
    getTimeline,
    getMyTimeline,
    setTracking,
}
