/**
 * Date / time helpers for attendance.
 *
 * Conventions
 * - A "date string" is a local calendar date "YYYY-MM-DD" in the branch time zone.
 * - `@db.Date` columns store that date as UTC midnight (see `toDbDate`).
 * - Policy times are local "HH:mm" strings; punches are real instants (UTC).
 */

export const DEFAULT_TIME_ZONE = "Asia/Dhaka";

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isValidTime = (value: string) => TIME_REGEX.test(value);
const isValidDate = (value: string) => DATE_REGEX.test(value) && !Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime());

// "09:30" -> 570
const timeToMinutes = (time: string): number => {
    const [h, m] = time.split(":").map(Number);
    return h * 60 + m;
}

// 570 -> "09:30" (wraps past midnight)
const minutesToTime = (minutes: number): string => {
    const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
    const h = Math.floor(normalized / 60);
    const m = normalized % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// "2026-11-24" -> Date(2026-11-24T00:00:00Z) for @db.Date columns
const toDbDate = (dateStr: string): Date => new Date(`${dateStr}T00:00:00.000Z`);

// Date from a @db.Date column -> "2026-11-24"
const fromDbDate = (date: Date): string => date.toISOString().slice(0, 10);

const addDays = (dateStr: string, days: number): string => {
    const d = toDbDate(dateStr);
    d.setUTCDate(d.getUTCDate() + days);
    return fromDbDate(d);
}

// inclusive list of dates
const eachDate = (fromDate: string, toDate: string): string[] => {
    const dates: string[] = [];
    for (let d = fromDate; d <= toDate; d = addDays(d, 1)) {
        dates.push(d);
    }
    return dates;
}

const diffInDays = (fromDate: string, toDate: string): number =>
    Math.round((toDbDate(toDate).getTime() - toDbDate(fromDate).getTime()) / 86_400_000);

// 0 = Sunday ... 6 = Saturday
const weekdayOf = (dateStr: string): number => toDbDate(dateStr).getUTCDay();

/** Local date / minutes-of-day of an instant in a time zone. */
const getZonedParts = (instant: Date, timeZone: string) => {
    const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
    });

    const parts = Object.fromEntries(formatter.formatToParts(instant).map((p) => [p.type, p.value]));
    const dateStr = `${parts.year}-${parts.month}-${parts.day}`;

    return {
        dateStr,
        minutes: Number(parts.hour) * 60 + Number(parts.minute),
        seconds: Number(parts.second),
        time: `${parts.hour}:${parts.minute}`,
    };
}

// offset (local - UTC) in minutes for a time zone at an instant
const getOffsetMinutes = (instant: Date, timeZone: string): number => {
    const p = getZonedParts(instant, timeZone);
    const asUtc = toDbDate(p.dateStr).getTime() + p.minutes * 60_000 + p.seconds * 1000;
    return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** Local "YYYY-MM-DD" + "HH:mm" in a time zone -> real instant. */
const zonedTimeToUtc = (dateStr: string, time: string, timeZone: string): Date => {
    const guess = toDbDate(dateStr).getTime() + timeToMinutes(time) * 60_000;
    let utc = guess - getOffsetMinutes(new Date(guess), timeZone) * 60_000;
    // second pass handles DST edges
    utc = guess - getOffsetMinutes(new Date(utc), timeZone) * 60_000;
    return new Date(utc);
}

const todayIn = (timeZone: string): string => getZonedParts(new Date(), timeZone).dateStr;

/** True for an IANA time zone name the runtime knows, e.g. "Asia/Dhaka". */
const isValidTimeZone = (timeZone: string): boolean => {
    try {
        new Intl.DateTimeFormat("en", { timeZone });
        return true;
    } catch {
        return false;
    }
}

/** Office time zone: the branch's own if set, else the company's, else Asia/Dhaka. */
const resolveTimeZone = (branchTimeZone?: string | null, companyTimeZone?: string | null): string =>
    branchTimeZone || companyTimeZone || DEFAULT_TIME_ZONE;

/** Same, from an employee row selected with `branch.timeZone` and `company.timeZone`. */
const timeZoneOf = (employee: { branch?: { timeZone: string | null } | null; company?: { timeZone: string } | null }) =>
    resolveTimeZone(employee.branch?.timeZone, employee.company?.timeZone);

export const dateTimeUtils = {
    isValidTimeZone,
    resolveTimeZone,
    timeZoneOf,
    isValidTime,
    isValidDate,
    timeToMinutes,
    minutesToTime,
    toDbDate,
    fromDbDate,
    addDays,
    eachDate,
    diffInDays,
    weekdayOf,
    getZonedParts,
    zonedTimeToUtc,
    todayIn,
}
