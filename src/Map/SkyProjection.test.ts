import { describe, expect, it } from "vitest";
import { SkyFrame } from "../Astronomy/Sky.ts";
import type { SkyPoint } from "../Data/Catalog.ts";
import { defaultViewState, dragGlobe, makeProjection, type ViewState } from "./SkyProjection.ts";

const frame = new SkyFrame(new Date("2026-12-19T20:00:00Z"), { latitude: 61.7, longitude: 27.3 });
const width = 800;
const height = 600;

const project = (view: ViewState, azimuth: number, altitude: number) => {
    const { projection } = makeProjection(view, frame, width, height);
    return projection(frame.toSky({ azimuth, altitude })) as [number, number];
};

describe("dome view", () => {
    const view: ViewState = { ...defaultViewState, mode: "dome", dome: { azimuth: 180, altitude: 30, fov: 90 } };

    it("puts the view direction at the center with the zenith up", () => {
        const [x, y] = project(view, 180, 30);
        expect(x).toBeCloseTo(width / 2, 3);
        expect(y).toBeCloseTo(height / 2, 3);
        const zenith = project(view, 0, 90);
        expect(Math.abs(zenith[0] - width / 2)).toBeLessThan(0.01);
        expect(zenith[1]).toBeLessThan(height / 2);
    });

    it("shows the east on the left when looking south", () => {
        const east = project(view, 135, 30);
        const west = project(view, 225, 30);
        expect(east[0]).toBeLessThan(width / 2);
        expect(west[0]).toBeGreaterThan(width / 2);
    });
});

describe("chart view", () => {
    const view: ViewState = { ...defaultViewState, mode: "chart" };

    it("puts the zenith at the center, the north up and the east on the left", () => {
        const zenith = project(view, 0, 90);
        expect(zenith[0]).toBeCloseTo(width / 2, 3);
        expect(zenith[1]).toBeCloseTo(height / 2, 3);
        const north = project(view, 0, 0);
        expect(north[0]).toBeCloseTo(width / 2, 3);
        expect(north[1]).toBeLessThan(height / 2);
        const east = project(view, 90, 0);
        expect(east[0]).toBeLessThan(width / 2);
        const { radius } = makeProjection(view, frame, width, height);
        expect(height / 2 - north[1]).toBeCloseTo(radius, 3);
    });
});

describe("globe view", () => {
    const view: ViewState = { ...defaultViewState, mode: "globe", globe: { rotation: [-40, -20, 10], zoom: 1 } };

    it("shows the far side where it is seen through the globe", () => {
        const { projection, back, center } = makeProjection(view, frame, width, height);
        const front = projection.invert!(center) as SkyPoint;
        const antipode: SkyPoint = [front[0] + 180, -front[1]];
        const p = back!(antipode)!;
        expect(p[0]).toBeCloseTo(center[0], 3);
        expect(p[1]).toBeCloseTo(center[1], 3);
        // A point on the rim of the globe is at the same place on both sides.
        const rimPoint = projection.invert!([center[0] + 0.999 * 284, center[1]]) as SkyPoint;
        const front2 = projection(rimPoint)!;
        const back2 = back!(rimPoint)!;
        expect(Math.hypot(front2[0] - back2[0], front2[1] - back2[1])).toBeLessThan(15);
    });

    it("turns the globe so the dragged point follows the pointer", () => {
        const { projection, center } = makeProjection(view, frame, width, height);
        const start = projection.invert!([center[0] + 50, center[1] - 30]) as SkyPoint;
        const rotation = dragGlobe(view.globe.rotation, start, [center[0] + 120, center[1] + 40], projection);
        expect(rotation).not.toBeNull();
        const turned = makeProjection({ ...view, globe: { ...view.globe, rotation: rotation! } }, frame, width, height);
        const p = turned.projection(start)!;
        expect(p[0]).toBeCloseTo(center[0] + 120, 1);
        expect(p[1]).toBeCloseTo(center[1] + 40, 1);
    });
});
