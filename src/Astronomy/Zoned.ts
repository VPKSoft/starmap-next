/**
 * Calendar dates and IANA time zones without a date library: the browser's `Intl` API knows the time zone rules,
 * these helpers only convert between a wall-clock date in a time zone and an instant (`Date`).
 */

/** A day of the calendar, independent of any time zone. `month` is 1–12. */
type CalendarDate = { year: number; month: number; day: number };

/** A range of instants, `start` inclusive and `end` exclusive (one local day is 23–25 hours long). */
type TimeRange = { start: Date; end: Date };

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Gets a cached formatter that gives the numeric wall-clock parts of an instant in the time zone. */
const getPartsFormatter = (timeZone: string) => {
    let formatter = formatters.get(timeZone);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat("en-US", {
            timeZone,
            hourCycle: "h23",
            year: "numeric",
            month: "numeric",
            day: "numeric",
            hour: "numeric",
            minute: "numeric",
            second: "numeric",
        });
        formatters.set(timeZone, formatter);
    }
    return formatter;
};

/** Gets the wall-clock date and time of an instant in the time zone. */
const getZonedParts = (instant: Date, timeZone: string) => {
    const parts: Record<string, number> = {};
    for (const part of getPartsFormatter(timeZone).formatToParts(instant)) {
        if (part.type !== "literal") {
            parts[part.type] = Number(part.value);
        }
    }
    return {
        year: parts.year,
        month: parts.month,
        day: parts.day,
        hour: parts.hour % 24,
        minute: parts.minute,
        second: parts.second,
    };
};

/** Gets the offset of the time zone from UTC at the instant, in minutes (east positive, e.g. 120 for UTC+2). */
const getUtcOffsetMinutes = (instant: Date, timeZone: string) => {
    const p = getZonedParts(instant, timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const whole = Math.floor(instant.getTime() / 1000) * 1000;
    return Math.round((asUtc - whole) / 60000);
};

/** Gets the instant of a wall-clock time in the time zone. */
const zonedTimeToInstant = (date: CalendarDate, timeZone: string, hour = 0, minute = 0) => {
    const guess = Date.UTC(date.year, date.month - 1, date.day, hour, minute);
    const offset = getUtcOffsetMinutes(new Date(guess), timeZone);
    let result = guess - offset * 60000;
    // Near a daylight saving change the offset at the result can differ from the guess.
    const offset2 = getUtcOffsetMinutes(new Date(result), timeZone);
    if (offset2 !== offset) {
        result = guess - offset2 * 60000;
    }
    return new Date(result);
};

/** Gets the calendar date of an instant in the time zone. */
const toCalendarDate = (instant: Date, timeZone: string): CalendarDate => {
    const { year, month, day } = getZonedParts(instant, timeZone);
    return { year, month, day };
};

/** Adds days to a calendar date. */
const addDays = (date: CalendarDate, days: number): CalendarDate => {
    const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
};

/** Adds months to a calendar date; the day is clamped to the length of the target month. */
const addMonths = (date: CalendarDate, months: number): CalendarDate => {
    const first = new Date(Date.UTC(date.year, date.month - 1 + months, 1));
    const year = first.getUTCFullYear();
    const month = first.getUTCMonth() + 1;
    return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
};

/** Gets the number of days in the month (1–12). */
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Gets the day of the week: 0 = Sunday … 6 = Saturday. */
const dayOfWeek = (date: CalendarDate) => new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();

/** Gets the ISO 8601 week number (weeks start on Monday, week 1 contains the year's first Thursday). */
const isoWeek = (date: CalendarDate) => {
    const d = new Date(Date.UTC(date.year, date.month - 1, date.day));
    const weekDay = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - weekDay); // The Thursday of the same week.
    const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
    return Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
};

/** Gets a value indicating whether the two calendar dates are the same day. */
const isSameDay = (a: CalendarDate, b: CalendarDate) => a.year === b.year && a.month === b.month && a.day === b.day;

/** Gets the range of instants of one local day in the time zone. */
const getDayRange = (date: CalendarDate, timeZone: string): TimeRange => ({
    start: zonedTimeToInstant(date, timeZone),
    end: zonedTimeToInstant(addDays(date, 1), timeZone),
});

/** Gets today in the time zone. */
const today = (timeZone: string) => toCalendarDate(new Date(), timeZone);

/** Formats a calendar date as `YYYY-MM-DD`. */
const toIsoDate = (date: CalendarDate) =>
    `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;

/** Gets a value indicating whether the time zone is known to this browser. */
const isValidTimeZone = (timeZone: string) => {
    try {
        new Intl.DateTimeFormat("en-US", { timeZone });
        return true;
    } catch {
        return false;
    }
};

/** Gets the time zone of this device. */
const getDeviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Gets the IANA time zones this browser knows, or just the device's own if the browser cannot list them. */
const getTimeZones = (): string[] => {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
    const zones = intl.supportedValuesOf?.("timeZone") ?? [];
    const device = getDeviceTimeZone();
    return zones.includes(device) ? zones : [device, ...zones];
};

export type { CalendarDate, TimeRange };
export {
    addDays,
    addMonths,
    dayOfWeek,
    daysInMonth,
    getDayRange,
    getDeviceTimeZone,
    getTimeZones,
    getUtcOffsetMinutes,
    getZonedParts,
    isoWeek,
    isSameDay,
    isValidTimeZone,
    toCalendarDate,
    today,
    toIsoDate,
    zonedTimeToInstant,
};
