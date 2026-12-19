import { describe, expect, it } from "vitest";
import {
    getConstellationShape,
    getConstellationStars,
    isConstellationVisibleAt,
} from "../Map/ConstellationGeometry.ts";
import { constellationCatalog, constellationsById } from "./Catalog.ts";
import { constellationFamily, constellationSets, constellationSetsById } from "./ConstellationSets.ts";

const ids = (setId: Parameters<typeof constellationSetsById.get>[0], latitude = 60) =>
    constellationSetsById.get(setId)?.ids(latitude) ?? [];

describe("constellation sets", () => {
    it("name only known constellations", () => {
        for (const set of constellationSets) {
            for (const id of set.ids(0)) {
                expect(constellationsById.has(id), `${set.id}: ${id}`).toBe(true);
            }
        }
    });

    it("have the families hold each of the 88 constellations once", () => {
        const families = constellationSets.filter(s => s.group === "families").flatMap(s => s.ids(0));
        expect(families).toHaveLength(88);
        expect(new Set(families)).toEqual(new Set(constellationCatalog.map(c => c.id)));
        expect(new Set(families).size).toBe(88);
        expect(constellationFamily("Ori")).toBe("orion");
        expect(constellationFamily("UMa")).toBe("ursaMajor");
        // Serpens is in the catalog as its two parts, but is one constellation by its abbreviation.
        expect(constellationsById.get("Ser")?.la).toBe("Serpens");
        expect(constellationsById.size).toBe(88);
    });

    it("have the sizes of the classic lists", () => {
        expect(ids("all")).toHaveLength(88);
        expect(ids("zodiac")).toHaveLength(12);
        // Ptolemy's 48 with Argo Navis as its three modern parts.
        expect(ids("ptolemy")).toHaveLength(50);
        expect(ids("northern").length + ids("southern").length).toBe(88);
    });

    it("choose the constellations that rise at the latitude", () => {
        const helsinki = ids("visible", 60.2);
        expect(helsinki).toContain("Ori");
        expect(helsinki).toContain("Sco");
        expect(helsinki).not.toContain("Cru");
        expect(helsinki).not.toContain("Oct");
        expect(isConstellationVisibleAt("Cru", -33.9)).toBe(true);
        expect(isConstellationVisibleAt("UMi", -33.9)).toBe(false);
        expect(ids("visible", 0)).toHaveLength(88);
    });
});

describe("constellation geometry", () => {
    it("measures the areas of the constellations", () => {
        // The IAU areas: Hydra 1303, Crux 68 and Octans (around the south pole) 291 square degrees.
        expect(getConstellationShape("Hya")?.area).toBeCloseTo(1303, -1);
        expect(getConstellationShape("Cru")?.area).toBeCloseTo(68, 0);
        expect(getConstellationShape("Oct")?.area).toBeCloseTo(291, -1);
        // Serpens in two parts: the head (Caput) and the tail (Cauda).
        expect(getConstellationShape("Ser")?.area).toBeCloseTo(637, -1);
        const total = [...constellationsById.keys()].reduce(
            (sum, id) => sum + (getConstellationShape(id)?.area ?? 0),
            0
        );
        expect(total).toBeCloseTo(41253, -2);
    });

    it("finds the stars of a constellation, the brightest first", () => {
        const orion = getConstellationStars("Ori");
        expect(orion[0].name).toBe("Rigel");
        expect(orion.map(s => s.name)).toContain("Betelgeuse");
        expect(orion.every(s => s.constellation === undefined || s.constellation === "Ori")).toBe(true);
    });
});
