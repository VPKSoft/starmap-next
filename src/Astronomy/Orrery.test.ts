import { describe, expect, it } from "vitest";
import { getOrbitLine, getOrreryFacts, getOrreryPositions, orreryBodyIds, orreryGroup } from "./Orrery.ts";
import { smallBodyElements, smallBodyPosition } from "./SmallBodies.ts";

const degrees = Math.PI / 180;
const date = new Date(Date.UTC(2026, 11, 19, 12));

/** The J2000 obliquity of the ecliptic. */
const obliquity = 23.4392911 * degrees;

/** The J2000 right ascension and declination (degrees) of an ecliptic direction. */
const toEquatorial = ([x, y, z]: number[]) => {
    const ye = y * Math.cos(obliquity) - z * Math.sin(obliquity);
    const ze = y * Math.sin(obliquity) + z * Math.cos(obliquity);
    let ra = Math.atan2(ye, x) / degrees;
    if (ra < 0) {
        ra += 360;
    }
    return { ra, dec: Math.asin(ze / Math.hypot(x, ye, ze)) / degrees };
};

describe("solar system view", () => {
    const positions = getOrreryPositions(date);

    it("places every body", () => {
        expect([...positions.keys()].sort()).toEqual([...orreryBodyIds].sort());
        expect(
            positions
                .get("sun")
                ?.map(Math.abs)
                .every(v => v < 0.01)
        ).toBe(true);
    });

    it("puts the planets at their distances from the Sun", () => {
        const distance = (id: "earth" | "jupiter" | "neptune") => Math.hypot(...(positions.get(id) ?? []));
        expect(distance("earth")).toBeGreaterThan(0.98);
        expect(distance("earth")).toBeLessThan(1.02);
        expect(distance("jupiter")).toBeGreaterThan(4.9);
        expect(distance("jupiter")).toBeLessThan(5.5);
        expect(distance("neptune")).toBeGreaterThan(29.7);
        expect(distance("neptune")).toBeLessThan(30.4);
    });

    it("agrees with the sky positions of the dwarf planets", () => {
        const earth = positions.get("earth") ?? [0, 0, 0];
        const earthSun = Math.hypot(...earth);
        const jde = date.getTime() / 86400000 + 2440587.5 + 69 / 86400;
        for (const id of ["ceres", "eris", "makemake", "sedna"] as const) {
            const p = positions.get(id) ?? [0, 0, 0];
            const sky = smallBodyPosition(id, jde, earthSun);
            const geo = toEquatorial([p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]]);
            expect(Math.hypot(...p)).toBeCloseTo(sky.sunDistance, 2);
            expect(Math.abs(((geo.ra - sky.ra + 540) % 360) - 180)).toBeLessThan(0.2);
            expect(Math.abs(geo.dec - sky.dec)).toBeLessThan(0.2);
        }
    });

    it("traces closed orbits through the bodies", () => {
        for (const id of ["mars", "pluto", "eris"] as const) {
            const line = getOrbitLine(id, date) ?? [];
            const p = positions.get(id) ?? [0, 0, 0];
            const first = line[0];
            const last = line[line.length - 1];
            expect(Math.hypot(first[0] - last[0], first[1] - last[1], first[2] - last[2])).toBeLessThan(
                Math.hypot(...p) * 0.02
            );
            const nearest = Math.min(...line.map(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])));
            expect(nearest).toBeLessThan(Math.hypot(...p) * 0.03);
        }
        expect(getOrbitLine("sun", date)).toBeNull();
    });

    it("gives the facts of the bodies", () => {
        const earth = getOrreryFacts("earth", positions);
        expect(earth.gravity).toBeCloseTo(9.82, 1);
        expect(earth.density).toBeGreaterThan(5400);
        expect(earth.density).toBeLessThan(5600);
        expect(earth.orbit?.period).toBeCloseTo(1, 2);
        expect(earth.speed).toBeGreaterThan(29);
        expect(earth.speed).toBeLessThan(31);
        expect(earth.earthDistance).toBe(0);

        const eris = getOrreryFacts("eris", positions);
        expect(eris.kind).toBe("dwarfPlanet");
        expect(eris.orbit?.a).toBe(smallBodyElements.eris.a);
        expect(eris.orbit?.period).toBeGreaterThan(550);

        const sedna = getOrreryFacts("sedna", positions);
        expect(sedna.mass).toBeUndefined();
        expect(sedna.gravity).toBeUndefined();

        expect(getOrreryFacts("sun", positions).orbit).toBeUndefined();
        expect(orreryGroup("pluto")).toBe("dwarfPlanets");
        expect(orreryGroup("vesta")).toBe("minorBodies");
        expect(orreryGroup("sun")).toBeNull();
    });
});
