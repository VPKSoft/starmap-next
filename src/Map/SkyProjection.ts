/**
 * The map projections of the three views (d3-geo, ISC):
 *
 * - **dome**: the sky seen from the ground, a stereographic projection around the viewing direction with the
 *   zenith up; dragging looks around, zooming changes the field of view.
 * - **chart**: the whole visible sky as a round planisphere, a stereographic projection around the zenith with
 *   the north up and the east on the left; dragging turns the chart around the zenith.
 * - **globe**: the celestial sphere seen from outside as a 3D globe (orthographic projection) that turns freely
 *   in every direction with the mouse or a finger (quaternion "versor" dragging); the far side shows through.
 *
 * The sky is in J2000 right ascension (as the longitude) and declination (as the latitude). The sky seen from
 * inside is the mirror image of a globe seen from outside, so the dome and the chart are mirrored (reflectX).
 */
import { type GeoProjection, geoOrthographic, geoStereographic } from "d3-geo";
import versor from "versor";
import type { SkyFrame } from "../Astronomy/Sky.ts";
import type { SkyPoint } from "../Data/Catalog.ts";

/** The views of the map. */
type ViewMode = "dome" | "chart" | "globe";

const viewModes: readonly ViewMode[] = ["dome", "chart", "globe"];

/** The Euler angles of a d3-geo rotation, [λ, φ, γ] in degrees. */
type Rotation = [number, number, number];

/** The adjustable state of each view. */
type ViewState = {
    mode: ViewMode;
    dome: {
        /** The direction of the view center, from the north through the east (degrees). */
        azimuth: number;
        /** The altitude of the view center (degrees). */
        altitude: number;
        /** The field of view across the smaller side of the map (degrees). */
        fov: number;
    };
    chart: {
        /** The turn of the chart around the zenith (degrees). */
        rotation: number;
        zoom: number;
        /** The panning of a zoomed chart in pixels. */
        offset: [number, number];
    };
    globe: {
        rotation: Rotation;
        zoom: number;
    };
};

const defaultViewState: ViewState = {
    mode: "dome",
    dome: { azimuth: 180, altitude: 30, fov: 110 },
    chart: { rotation: 0, zoom: 1, offset: [0, 0] },
    globe: { rotation: [0, -45, 0], zoom: 0.8 },
};

/** The limits of the zoom of each view. */
const viewLimits = {
    domeFov: { min: 5, max: 200 },
    domeAltitude: { min: -30, max: 90 },
    chartZoom: { min: 0.8, max: 20 },
    globeZoom: { min: 0.4, max: 6 },
} as const;

/** A projection made for the map size and the view. */
type MapProjection = {
    /** The projection of the near side (the whole map in the dome and chart views). */
    projection: GeoProjection;
    /** The projection of the far side of the globe, which shows through; only in the globe view. */
    back: GeoProjection | null;
    /** The center of the map in pixels. */
    center: [number, number];
    /** The radius of the horizon circle (chart) or of the globe in pixels; in the dome view the half diagonal. */
    radius: number;
    /** The scale in pixels per degree near the center, for sizing the symbols. */
    pixelsPerDegree: number;
    /** The zoom relative to the default view of the mode (1 = the default zoom, 2 = twice as large). */
    magnification: number;
};

const radians = Math.PI / 180;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Wraps an angle to 0…360 degrees. */
const wrap360 = (value: number) => ((value % 360) + 360) % 360;

/**
 * Turns a projection around its center so that the reference point is straight up from the center.
 * The two possible turn directions (a mirrored projection turns the other way) are tried, and the better kept.
 */
const alignUp = (
    make: (gamma: number) => GeoProjection,
    reference: SkyPoint,
    center: [number, number],
    extraTurn = 0
): GeoProjection => {
    const p0 = make(0)(reference);
    if (!p0 || Math.hypot(p0[0] - center[0], p0[1] - center[1]) < 1e-6) {
        return make(extraTurn);
    }
    const angle = Math.atan2(p0[0] - center[0], -(p0[1] - center[1])) / radians;
    let best: GeoProjection | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const gamma of [angle, -angle]) {
        const candidate = make(gamma);
        const p = candidate(reference);
        if (!p) {
            continue;
        }
        const score = Math.abs(p[0] - center[0]) + (p[1] > center[1] ? 1e6 : 0);
        if (score < bestScore) {
            bestScore = score;
            best = candidate;
        }
    }
    const chosen = best ?? make(0);
    if (extraTurn === 0) {
        return chosen;
    }
    const [l, p, g] = chosen.rotate();
    return chosen.rotate([l, p, g + extraTurn]);
};

/** The stereographic scale for a field of view across a distance of pixels. */
const stereographicScale = (pixels: number, fov: number) => pixels / 2 / Math.tan((clamp(fov, 1, 300) / 4) * radians);

/** Gets the J2000 sky point at the center of the dome view. */
const domeCenter = (view: ViewState, frame: SkyFrame) =>
    frame.toSky({ azimuth: view.dome.azimuth, altitude: view.dome.altitude });

/** The space covered by the controls at the top and the bottom of the map, in pixels. */
type MapInsets = { top: number; bottom: number };

/**
 * Makes the projection of the view for a map of the size. The chart and the globe fit between the insets;
 * the dome fills the whole map.
 */
const makeProjection = (
    view: ViewState,
    frame: SkyFrame,
    width: number,
    height: number,
    insets: MapInsets = { top: 0, bottom: 0 }
): MapProjection => {
    const free = Math.max(height * 0.5, height - insets.top - insets.bottom);
    const fitsInsets = free < height;
    const center: [number, number] =
        view.mode === "dome" || !fitsInsets ? [width / 2, height / 2] : [width / 2, insets.top + free / 2];
    const small = Math.max(1, Math.min(width, view.mode === "dome" ? height : free));

    if (view.mode === "dome") {
        const { azimuth, altitude, fov } = view.dome;
        const c = domeCenter(view, frame);
        const scale = stereographicScale(small, fov);
        const make = (gamma: number) =>
            geoStereographic()
                .reflectX(true)
                .rotate([-c[0], -c[1], gamma])
                .translate(center)
                .scale(scale)
                .clipAngle(Math.min(179, fov * 1.2 + 60))
                .precision(0.5);
        // Up is toward the zenith; looking straight up, up is the horizon behind the zenith.
        const reference = altitude > 89.5 ? frame.toSky({ azimuth: azimuth + 180, altitude: 0 }) : frame.zenith;
        return {
            projection: alignUp(make, reference, center),
            back: null,
            center,
            radius: Math.hypot(width, height) / 2,
            pixelsPerDegree: (scale * radians) / 2,
            magnification: scale / stereographicScale(small, defaultViewState.dome.fov),
        };
    }

    if (view.mode === "chart") {
        const { rotation, zoom, offset } = view.chart;
        const radius = (small / 2 - 28) * zoom;
        const scale = radius;
        const shifted: [number, number] = [center[0] + offset[0], center[1] + offset[1]];
        const make = (gamma: number) =>
            geoStereographic()
                .reflectX(true)
                .rotate([-frame.zenith[0], -frame.zenith[1], gamma])
                .translate(shifted)
                .scale(scale)
                .clipAngle(90)
                .precision(0.5);
        const north = frame.toSky({ azimuth: 0, altitude: 0 });
        return {
            projection: alignUp(make, north, shifted, rotation),
            back: null,
            center: shifted,
            radius,
            pixelsPerDegree: (scale * radians) / 2,
            magnification: zoom / defaultViewState.chart.zoom,
        };
    }

    const { rotation, zoom } = view.globe;
    const radius = (small / 2 - 16) * zoom;
    const projection = geoOrthographic().rotate(rotation).translate(center).scale(radius).clipAngle(90).precision(0.5);
    return {
        projection,
        back: makeBackProjection(rotation, center, radius),
        center,
        radius,
        pixelsPerDegree: radius * radians,
        magnification: zoom / defaultViewState.globe.zoom,
    };
};

/**
 * The far side of an orthographic globe: the same rotation turned half around the vertical screen axis and
 * mirrored, so a point behind the globe lands where it would be seen through the globe.
 */
const makeBackProjection = (rotation: Rotation, center: [number, number], radius: number) => {
    const back = versor.rotation(versor.multiply(versor([180, 0, 0]), versor(rotation))) as Rotation;
    return geoOrthographic().rotate(back).reflectX(true).translate(center).scale(radius).clipAngle(90).precision(0.5);
};

/**
 * Turns the globe so that the sky point under the pointer at the drag start follows the pointer.
 * @returns The new rotation, or `null` when a pointer is off the globe.
 */
const dragGlobe = (
    startRotation: Rotation,
    startPoint: SkyPoint,
    pointer: [number, number],
    projection: GeoProjection
): Rotation | null => {
    const moved = projection.rotate(startRotation).invert?.(pointer);
    if (!moved || !Number.isFinite(moved[0]) || !Number.isFinite(moved[1])) {
        return null;
    }
    const v0 = versor.cartesian(startPoint);
    const v1 = versor.cartesian(moved as SkyPoint);
    const q = versor.multiply(versor(startRotation), versor.delta(v0, v1));
    return versor.rotation(q) as Rotation;
};

/** A rotation of the globe that brings the sky point to the center, keeping the north pole up. */
const globeRotationFor = ([ra, dec]: SkyPoint): Rotation => [-ra, -dec, 0];

export type { MapInsets, MapProjection, Rotation, ViewMode, ViewState };
export {
    clamp,
    defaultViewState,
    domeCenter,
    dragGlobe,
    globeRotationFor,
    makeBackProjection,
    makeProjection,
    stereographicScale,
    viewLimits,
    viewModes,
    wrap360,
};
