import { describe, expect, it } from "vitest";
import {
    addDays,
    addMonths,
    dayOfWeek,
    getDayRange,
    getUtcOffsetMinutes,
    isoWeek,
    toCalendarDate,
    zonedTimeToInstant,
} from "./Zoned.ts";

describe("zoned dates", () => {
    it("converts wall-clock times to instants and back", () => {
        const instant = zonedTimeToInstant({ year: 2026, month: 7, day: 1 }, "Europe/Helsinki", 12, 30);
        expect(instant.toISOString()).toBe("2026-07-01T09:30:00.000Z");
        expect(toCalendarDate(instant, "America/Los_Angeles")).toEqual({ year: 2026, month: 7, day: 1 });
        expect(toCalendarDate(new Date("2026-07-01T23:30:00Z"), "Asia/Tokyo")).toEqual({
            year: 2026,
            month: 7,
            day: 2,
        });
    });

    it("knows the offsets and the length of the daylight saving days", () => {
        expect(getUtcOffsetMinutes(new Date("2026-01-15T12:00:00Z"), "Europe/Helsinki")).toBe(120);
        expect(getUtcOffsetMinutes(new Date("2026-07-15T12:00:00Z"), "Europe/Helsinki")).toBe(180);
        expect(getUtcOffsetMinutes(new Date("2026-07-15T12:00:00Z"), "Asia/Kolkata")).toBe(330);
        const autumn = getDayRange({ year: 2026, month: 10, day: 25 }, "Europe/Helsinki");
        expect(autumn.end.getTime() - autumn.start.getTime()).toBe(25 * 3600000);
    });

    it("does calendar arithmetic", () => {
        expect(addDays({ year: 2026, month: 12, day: 31 }, 1)).toEqual({ year: 2027, month: 1, day: 1 });
        expect(addMonths({ year: 2026, month: 1, day: 31 }, 1)).toEqual({ year: 2026, month: 2, day: 28 });
        expect(dayOfWeek({ year: 2026, month: 12, day: 19 })).toBe(6);
        expect(isoWeek({ year: 2026, month: 12, day: 31 })).toBe(53);
        expect(isoWeek({ year: 2027, month: 1, day: 4 })).toBe(1);
    });
});
