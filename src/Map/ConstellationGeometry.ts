/**
 * The shape of a constellation on the sphere: its center, extent and area from the IAU boundaries, and its
 * stars. Used by the constellation view and the constellation sets.
 */
import { geoArea, geoCentroid, geoDistance } from "d3-geo";
import { getConstellationAt } from "../Astronomy/Sky.ts";
import { constellationBoundaries, type SkyPoint, type Star, starCatalog } from "../Data/Catalog.ts";

const radians = Math.PI / 180;
const degrees = 180 / Math.PI;

/** The square degrees of the whole sphere. */
const fullSkySquareDegrees = 4 * Math.PI * degrees * degrees;

/** The shape of a constellation. */
type ConstellationShape = {
    /** The center of the boundary corners. */
    center: SkyPoint;
    /** The angle from the center to the farthest boundary corner, in degrees. */
    radius: number;
    /** The area inside the IAU boundaries in square degrees. */
    area: number;
    /** The southernmost and northernmost declination of the boundaries. */
    declinations: [number, number];
};

/**
 * Adds points along the edges, so they follow the parallels and meridians of the boundary epoch (B1875) closely
 * when drawn or measured; the geometry functions would join the corners with great circles.
 */
const densify = (ring: SkyPoint[]): SkyPoint[] => {
    const result: SkyPoint[] = [];
    for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        result.push(a);
        const span = ((b[0] - a[0] + 540) % 360) - 180;
        const steps = Math.ceil(Math.max(Math.abs(span), Math.abs(b[1] - a[1])) / 0.5);
        for (let k = 1; k < steps; k++) {
            result.push([a[0] + (span * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]);
        }
    }
    return result;
};

const outlines = new Map<string, SkyPoint[][]>();

/** Gets the IAU boundaries of a constellation as closed rings, with the edges along parallels filled in. */
const getConstellationOutline = (id: string): SkyPoint[][] => {
    let outline = outlines.get(id);
    if (!outline) {
        outline = (constellationBoundaries[id] ?? []).map(ring => {
            const points = densify(ring);
            return [...points, points[0]];
        });
        outlines.set(id, outline);
    }
    return outline;
};

const shapes = new Map<string, ConstellationShape>();

/** Gets the shape of a constellation, or null for an unknown abbreviation. */
const getConstellationShape = (id: string): ConstellationShape | null => {
    const cached = shapes.get(id);
    if (cached) {
        return cached;
    }
    const rings = constellationBoundaries[id];
    if (!rings) {
        return null;
    }
    const corners = rings.flat();
    const center = geoCentroid({ type: "MultiPoint", coordinates: corners }) as SkyPoint;
    const radius = Math.max(...corners.map(p => geoDistance(center, p))) * degrees;
    // A ring is either way round; the smaller of the two areas is the inside.
    const area = getConstellationOutline(id).reduce((sum, ring) => {
        const squareDegrees = geoArea({ type: "Polygon", coordinates: [ring] }) * degrees * degrees;
        return sum + Math.min(squareDegrees, fullSkySquareDegrees - squareDegrees);
    }, 0);
    const decs = corners.map(p => p[1]);
    const shape: ConstellationShape = {
        center: [center[0] < 0 ? center[0] + 360 : center[0], center[1]],
        radius,
        area,
        declinations: [Math.min(...decs), Math.max(...decs)],
    };
    shapes.set(id, shape);
    return shape;
};

/** Gets the stars within the angle (degrees) of a point, the brightest first. */
const getStarsNear = (center: SkyPoint, angle: number): Star[] => {
    const limit = angle * radians;
    return starCatalog.filter(s => geoDistance(center, [s.ra, s.dec]) <= limit);
};

const members = new Map<string, Star[]>();

/** Gets the stars inside the boundaries of a constellation, the brightest first. */
const getConstellationStars = (id: string): Star[] => {
    const cached = members.get(id);
    if (cached) {
        return cached;
    }
    const shape = getConstellationShape(id);
    const stars = shape
        ? getStarsNear(shape.center, shape.radius + 1).filter(s => getConstellationAt([s.ra, s.dec]) === id)
        : [];
    members.set(id, stars);
    return stars;
};

/**
 * Gets a value indicating whether any part of a constellation rises above the horizon at the latitude.
 * @param id The constellation abbreviation.
 * @param latitude The latitude of the place in degrees.
 */
const isConstellationVisibleAt = (id: string, latitude: number) => {
    const shape = getConstellationShape(id);
    if (!shape) {
        return false;
    }
    return latitude >= 0 ? shape.declinations[1] > latitude - 90 : shape.declinations[0] < latitude + 90;
};

export type { ConstellationShape };
export {
    getConstellationOutline,
    getConstellationShape,
    getConstellationStars,
    getStarsNear,
    isConstellationVisibleAt,
};
