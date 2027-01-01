import { describe, expect, it } from "vitest";
import { constellationBoundaries } from "../Data/Catalog.ts";
import { getConstellationOutline, makeFigureProjection } from "./ConstellationGeometry.ts";

const size = 600;
const padding = 20;
const ids = Object.keys(constellationBoundaries);
const rotations = [-180, -135, -60, 0, 30, 45, 90, 180];

const make = (id: string, rotation: number, mirror = false) => {
    const projection = makeFigureProjection(id, { size, padding, rotation, mirror });
    if (!projection) {
        throw new Error(`No projection for ${id}`);
    }
    return projection;
};

describe("constellation figure projection", () => {
    it("keeps the scale and the center when the figure is turned", () => {
        for (const id of ids) {
            for (const mirror of [false, true]) {
                const upright = make(id, 0, mirror);
                const center = upright.invert?.([size / 2, size / 2]) as [number, number];
                for (const rotation of rotations) {
                    const turned = make(id, rotation, mirror);
                    expect(turned.scale()).toBeCloseTo(upright.scale(), 6);
                    const [x, y] = turned(center) as [number, number];
                    expect(x).toBeCloseTo(size / 2, 3);
                    expect(y).toBeCloseTo(size / 2, 3);
                }
            }
        }
    });

    it("keeps the boundaries inside the box at every angle", () => {
        for (const id of ids) {
            for (const rotation of rotations) {
                const projection = make(id, rotation);
                const values = getConstellationOutline(id)
                    .flat()
                    .flatMap(p => projection(p) as [number, number]);
                expect(Math.min(...values)).toBeGreaterThanOrEqual(padding - 0.01);
                expect(Math.max(...values)).toBeLessThanOrEqual(size - padding + 0.01);
            }
        }
    });

    it("gives null for an unknown constellation", () => {
        expect(makeFigureProjection("Xxx", { size, padding, rotation: 0, mirror: false })).toBeNull();
    });
});
