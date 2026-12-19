import type { CalendarDate } from "../Astronomy/Zoned.ts";

/** The clock: 24-hour or 12-hour (AM/PM). */
type HourCycle = "h23" | "h12";

const cache = new Map<string, Intl.DateTimeFormat>();

const getFormatter = (key: string, locale: string, options: Intl.DateTimeFormatOptions) => {
    const cacheKey = `${locale}|${key}`;
    let formatter = cache.get(cacheKey);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat(locale, options);
        cache.set(cacheKey, formatter);
    }
    return formatter;
};

/** Formats the time of an instant in the time zone, e.g. `07:42`; `-` for no time. */
const formatTime = (time: Date | null | undefined, timeZone: string, locale: string, hourCycle: HourCycle) => {
    if (!time) {
        return "-";
    }
    return getFormatter(`time|${timeZone}|${hourCycle}`, locale, {
        timeZone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle,
    }).format(time);
};

/** Formats the date and time of an instant in the time zone. */
const formatDateTime = (time: Date, timeZone: string, locale: string, hourCycle: HourCycle) =>
    getFormatter(`datetime|${timeZone}|${hourCycle}`, locale, {
        timeZone,
        weekday: "short",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle,
    }).format(time);

/** Formats a calendar date in long form, e.g. `Saturday, 19 December 2026`. */
const formatLongDate = (date: CalendarDate, locale: string) =>
    getFormatter("longdate", locale, {
        timeZone: "UTC",
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
    }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));

/** Formats a calendar date in short form with the weekday, e.g. `Sat, 19 Dec 2026`. */
const formatShortDate = (date: CalendarDate, locale: string) =>
    getFormatter("shortdate", locale, {
        timeZone: "UTC",
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
    }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));

/** Formats the month and year, e.g. `December 2026`. */
const formatMonth = (date: CalendarDate, locale: string) =>
    getFormatter("month", locale, { timeZone: "UTC", year: "numeric", month: "long" }).format(
        new Date(Date.UTC(date.year, date.month - 1, 1))
    );

/** Gets the short names of the weekdays, index 0 = Sunday. */
const getWeekdayNames = (locale: string) => {
    const formatter = getFormatter("weekday", locale, { timeZone: "UTC", weekday: "short" });
    // 2023-01-01 was a Sunday.
    return Array.from({ length: 7 }, (_, i) => formatter.format(new Date(Date.UTC(2023, 0, 1 + i))));
};

/** Formats a duration in minutes as `h:mm`. */
const formatDuration = (minutes: number) => {
    const total = Math.round(minutes);
    const h = Math.floor(total / 60);
    const m = total % 60;
    return `${h}:${String(m).padStart(2, "0")}`;
};

/** Formats a UTC offset in minutes, e.g. `UTC+2` or `UTC+5:30`. */
const formatUtcOffset = (minutes: number) => {
    const sign = minutes < 0 ? "−" : "+";
    const abs = Math.abs(minutes);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `UTC${sign}${h}${m === 0 ? "" : `:${String(m).padStart(2, "0")}`}`;
};

const numberFormats = new Map<string, Intl.NumberFormat>();

/** Formats a number with a fixed count of decimals in the locale. */
const formatNumber = (value: number, locale: string, decimals = 0) => {
    const key = `${locale}|${decimals}`;
    let formatter = numberFormats.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
        numberFormats.set(key, formatter);
    }
    return formatter.format(value);
};

/** Formats a latitude, e.g. `61.6886° N`. */
const formatLatitude = (value: number) => `${Math.abs(value).toFixed(4)}° ${value < 0 ? "S" : "N"}`;

/** Formats a longitude, e.g. `27.2723° E`. */
const formatLongitude = (value: number) => `${Math.abs(value).toFixed(4)}° ${value < 0 ? "W" : "E"}`;

export type { HourCycle };
export {
    formatDateTime,
    formatDuration,
    formatLatitude,
    formatLongDate,
    formatLongitude,
    formatMonth,
    formatNumber,
    formatShortDate,
    formatTime,
    formatUtcOffset,
    getWeekdayNames,
};
