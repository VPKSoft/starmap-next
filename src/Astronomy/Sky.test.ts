import { describe, expect, it } from "vitest";
import { starCatalog } from "../Data/Catalog.ts";
import {
    angularDistance,
    getConstellationAt,
    getRiseSet,
    getSkyCondition,
    getSolarSystem,
    getTwilights,
    SkyFrame,
} from "./Sky.ts";

const mikkeli = { latitude: 61.68857, longitude: 27.27227, elevation: 84 };
const polaris = starCatalog.find(s => s.name === "Polaris");
const sirius = starCatalog.find(s => s.name === "Sirius");

describe("SkyFrame", () => {
    const frame = new SkyFrame(new Date("2026-12-19T20:00:00Z"), mikkeli);

    it("puts Polaris at the altitude of the latitude, in the north", () => {
        expect(polaris).toBeDefined();
        const h = frame.toHorizontal([polaris!.ra, polaris!.dec]);
        expect(Math.abs(h.altitude - mikkeli.latitude)).toBeLessThan(1.2);
        expect(Math.min(h.azimuth, 360 - h.azimuth)).toBeLessThan(2);
    });

    it("converts horizontal coordinates to the sky and back", () => {
        const point = frame.toSky({ azimuth: 123.4, altitude: 37.5 });
        const back = frame.toHorizontal(point);
        expect(back.azimuth).toBeCloseTo(123.4, 6);
        expect(back.altitude).toBeCloseTo(37.5, 6);
        expect(angularDistance(frame.zenith, frame.toSky({ azimuth: 10, altitude: 90 }))).toBeLessThan(1e-6);
    });
});

describe("getSolarSystem", () => {
    const objects = getSolarSystem(new SkyFrame(new Date("2026-12-19T20:00:00Z"), mikkeli));

    it("has the Sun, the Moon, the planets and the small bodies", () => {
        const ids = objects.map(o => o.id);
        expect(ids).toContain("sun");
        expect(ids).toContain("jupiter");
        expect(ids).toContain("ceres");
        expect(ids).toContain("eris");
    });

    it("keeps the small bodies near the Sun's distance and gives plausible magnitudes", () => {
        const ceres = objects.find(o => o.id === "ceres")!;
        expect(ceres.distance).toBeGreaterThan(1.5);
        expect(ceres.distance).toBeLessThan(3.9);
        expect(ceres.magnitude).toBeGreaterThan(6);
        expect(ceres.magnitude).toBeLessThan(10);
        const eris = objects.find(o => o.id === "eris")!;
        expect(eris.distance).toBeGreaterThan(90);
        expect(eris.magnitude).toBeGreaterThan(17);
    });

    it("places the Sun on the ecliptic in Sagittarius in December", () => {
        const sun = objects.find(o => o.id === "sun")!;
        expect(getConstellationAt(sun.position)).toBe("Sgr");
    });
});

describe("rise, set and twilights", () => {
    it("finds the rise and set of Sirius at Mikkeli", () => {
        const times = getRiseSet({ position: [sirius!.ra, sirius!.dec] }, new Date("2026-12-19T00:00:00Z"), mikkeli);
        expect(times.rise).not.toBeNull();
        expect(times.set).not.toBeNull();
        expect(times.transitAltitude).toBeGreaterThan(10);
        expect(times.transitAltitude).toBeLessThan(13);
    });

    it("tells that Polaris never sets at Mikkeli", () => {
        const times = getRiseSet({ position: [polaris!.ra, polaris!.dec] }, new Date("2026-12-19T00:00:00Z"), mikkeli);
        expect(times.alwaysUp).toBe(true);
    });

    it("finds the twilights of a winter night", () => {
        const night = getTwilights(new Date("2026-12-19T10:00:00Z"), mikkeli);
        expect(night.civil.dusk!.getTime()).toBeLessThan(night.astronomical.dusk!.getTime());
        expect(night.astronomical.dawn!.getTime()).toBeLessThan(night.civil.dawn!.getTime());
    });

    it("names the sky condition by the Sun's altitude", () => {
        expect(getSkyCondition(10)).toBe("day");
        expect(getSkyCondition(-3)).toBe("civil");
        expect(getSkyCondition(-15)).toBe("astronomical");
        expect(getSkyCondition(-30)).toBe("night");
    });
});
