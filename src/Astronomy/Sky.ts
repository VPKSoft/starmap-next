/**
 * The sky at a place and a time, calculated with Astronomy Engine (MIT, https://github.com/cosinekitty/astronomy):
 * the orientation of the horizon on the J2000 sky, the Sun, the Moon and the planets, rise, transit and set times
 * of any object and the twilights. The dwarf planets and asteroids come from {@link smallBodyPosition}.
 *
 * The map works in J2000 right ascension and declination (degrees) and turns the whole sphere to the horizon of
 * the place; precession and nutation are in the rotation matrices of Astronomy Engine.
 */
import * as Astronomy from "astronomy-engine";
import type { SkyPoint } from "../Data/Catalog.ts";
import { type SmallBodyId, smallBodyIds, smallBodyPosition } from "./SmallBodies.ts";

const degrees = Math.PI / 180;

/** The place of the observer. */
type ObserverPlace = { latitude: number; longitude: number; elevation?: number };

/** Creates an Astronomy Engine observer. */
const makeObserver = (place: ObserverPlace) =>
    new Astronomy.Observer(place.latitude, place.longitude, place.elevation ?? 0);

/** A unit vector. */
type Vector3 = [number, number, number];

/** Converts a sky point (degrees) to a unit vector. */
const toVector = ([ra, dec]: SkyPoint): Vector3 => {
    const cd = Math.cos(dec * degrees);
    return [cd * Math.cos(ra * degrees), cd * Math.sin(ra * degrees), Math.sin(dec * degrees)];
};

/** Converts a vector to a sky point (degrees, right ascension 0…360). */
const fromVector = ([x, y, z]: Vector3): SkyPoint => {
    let ra = Math.atan2(y, x) / degrees;
    if (ra < 0) {
        ra += 360;
    }
    const r = Math.hypot(x, y, z);
    return [ra, Math.asin(Math.max(-1, Math.min(1, z / r))) / degrees];
};

/** Multiplies a vector by an Astronomy Engine rotation matrix (the same convention as `RotateVector`). */
const rotate = (m: number[][], [x, y, z]: Vector3): Vector3 => [
    m[0][0] * x + m[1][0] * y + m[2][0] * z,
    m[0][1] * x + m[1][1] * y + m[2][1] * z,
    m[0][2] * x + m[1][2] * y + m[2][2] * z,
];

/** The angular distance of two sky points in degrees. */
const angularDistance = (a: SkyPoint, b: SkyPoint) => {
    const [x1, y1, z1] = toVector(a);
    const [x2, y2, z2] = toVector(b);
    return Math.acos(Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2))) / degrees;
};

/** Horizontal coordinates: azimuth from the north through the east, altitude above the horizon (degrees). */
type HorizontalPoint = { azimuth: number; altitude: number };

/**
 * The orientation of the local horizon on the J2000 sky at a time and place: converts between the horizontal
 * coordinates and the J2000 equatorial coordinates. Refraction is left out (it is under 0.6°).
 */
class SkyFrame {
    readonly time: Astronomy.AstroTime;
    readonly observer: Astronomy.Observer;
    private readonly horToEqj: number[][];
    private readonly eqjToHor: number[][];
    /** The zenith on the J2000 sky. */
    readonly zenith: SkyPoint;

    constructor(date: Date, place: ObserverPlace) {
        this.time = Astronomy.MakeTime(date);
        this.observer = makeObserver(place);
        this.horToEqj = Astronomy.Rotation_HOR_EQJ(this.time, this.observer).rot;
        this.eqjToHor = Astronomy.Rotation_EQJ_HOR(this.time, this.observer).rot;
        this.zenith = this.toSky({ azimuth: 0, altitude: 90 });
    }

    /** Converts horizontal coordinates to a J2000 sky point. */
    toSky({ azimuth, altitude }: HorizontalPoint): SkyPoint {
        // The horizontal frame of Astronomy Engine: x north, y west, z zenith.
        const ca = Math.cos(altitude * degrees);
        return fromVector(
            rotate(this.horToEqj, [
                ca * Math.cos(azimuth * degrees),
                -ca * Math.sin(azimuth * degrees),
                Math.sin(altitude * degrees),
            ])
        );
    }

    /** Converts a J2000 sky point to horizontal coordinates. */
    toHorizontal(point: SkyPoint): HorizontalPoint {
        const [x, y, z] = rotate(this.eqjToHor, toVector(point));
        let azimuth = Math.atan2(-y, x) / degrees;
        if (azimuth < 0) {
            azimuth += 360;
        }
        return { azimuth, altitude: Math.asin(Math.max(-1, Math.min(1, z))) / degrees };
    }
}

/** The Sun, the Moon and the planets of Astronomy Engine. */
const majorBodyIds = [
    "sun",
    "moon",
    "mercury",
    "venus",
    "mars",
    "jupiter",
    "saturn",
    "uranus",
    "neptune",
    "pluto",
] as const;

type MajorBodyId = (typeof majorBodyIds)[number];

/** Any solar system object on the map. */
type SolarSystemId = MajorBodyId | SmallBodyId;

const solarSystemIds: readonly SolarSystemId[] = [...majorBodyIds, ...smallBodyIds];

const bodies: Record<MajorBodyId, Astronomy.Body> = {
    sun: Astronomy.Body.Sun,
    moon: Astronomy.Body.Moon,
    mercury: Astronomy.Body.Mercury,
    venus: Astronomy.Body.Venus,
    mars: Astronomy.Body.Mars,
    jupiter: Astronomy.Body.Jupiter,
    saturn: Astronomy.Body.Saturn,
    uranus: Astronomy.Body.Uranus,
    neptune: Astronomy.Body.Neptune,
    pluto: Astronomy.Body.Pluto,
};

/** The kind of a solar system object. */
type SolarSystemKind = "sun" | "moon" | "planet" | "dwarfPlanet" | "asteroid" | "centaur";

const solarSystemKind = (id: SolarSystemId): SolarSystemKind => {
    switch (id) {
        case "sun":
            return "sun";
        case "moon":
            return "moon";
        case "pluto":
        case "ceres":
        case "haumea":
        case "makemake":
        case "eris":
        case "orcus":
        case "quaoar":
        case "gonggong":
        case "sedna":
            return "dwarfPlanet";
        case "pallas":
        case "juno":
        case "vesta":
            return "asteroid";
        case "chiron":
            return "centaur";
        default:
            return "planet";
    }
};

/** The equatorial radii (km) for the apparent sizes. */
const radiusKm: Partial<Record<SolarSystemId, number>> = {
    sun: 696000,
    moon: 1737.4,
    mercury: 2439.7,
    venus: 6051.8,
    mars: 3396.2,
    jupiter: 71492,
    saturn: 60268,
    uranus: 25559,
    neptune: 24764,
    pluto: 1188.3,
};

/** The position and the appearance of a solar system object. */
type SolarSystemObject = {
    id: SolarSystemId;
    kind: SolarSystemKind;
    /** The topocentric J2000 position (geocentric for the small bodies). */
    position: SkyPoint;
    /** The distance from the observer (AU). */
    distance: number;
    /** The apparent visual magnitude. */
    magnitude: number;
    /** The lit fraction of the disc, 0…1. */
    illumination: number;
    /** The angle Sun–object–Earth (degrees). */
    phaseAngle: number;
    /** The angular distance from the Sun (degrees). */
    elongation: number;
    /** The apparent diameter in arc seconds, if known. */
    diameter?: number;
};

const kmPerAu = 149597870.7;

/** Calculates the positions of the Sun, the Moon, the planets and the small bodies. */
const getSolarSystem = (frame: SkyFrame): SolarSystemObject[] => {
    const { time, observer } = frame;
    const sun = Astronomy.Equator(Astronomy.Body.Sun, time, observer, false, true);
    const sunPoint: SkyPoint = [sun.ra * 15, sun.dec];
    const result: SolarSystemObject[] = [];

    for (const id of majorBodyIds) {
        const body = bodies[id];
        const eq = id === "sun" ? sun : Astronomy.Equator(body, time, observer, false, true);
        const position: SkyPoint = [eq.ra * 15, eq.dec];
        const elongation = id === "sun" ? 0 : angularDistance(position, sunPoint);
        let magnitude = -26.74;
        let illumination = 1;
        let phaseAngle = 0;
        if (id !== "sun") {
            const info = Astronomy.Illumination(body, time);
            magnitude = info.mag;
            illumination = info.phase_fraction;
            phaseAngle = info.phase_angle;
        }
        const radius = radiusKm[id];
        result.push({
            id,
            kind: solarSystemKind(id),
            position,
            distance: eq.dist,
            magnitude,
            illumination,
            phaseAngle,
            elongation,
            diameter: radius ? ((2 * Math.atan(radius / (eq.dist * kmPerAu))) / degrees) * 3600 : undefined,
        });
    }

    const jde = 2451545 + time.tt;
    const earthSun = sun.dist;
    for (const id of smallBodyIds) {
        const p = smallBodyPosition(id, jde, earthSun);
        const phase = p.phaseAngle * degrees;
        result.push({
            id,
            kind: solarSystemKind(id),
            position: [p.ra, p.dec],
            distance: p.distance,
            magnitude: p.magnitude,
            illumination: (1 + Math.cos(phase)) / 2,
            phaseAngle: p.phaseAngle,
            elongation: p.elongation,
        });
    }
    return result;
};

/** The phase of the Moon: the ecliptic longitude difference Moon − Sun in degrees (0 new, 180 full). */
const getMoonPhaseAngle = (date: Date) => Astronomy.MoonPhase(date);

/** Rise, transit and set times; `null` when the event does not happen in the 24 hours searched. */
type RiseSetTimes = {
    rise: Date | null;
    transit: Date | null;
    set: Date | null;
    /** The altitude at the transit (degrees). */
    transitAltitude: number | null;
    /** The object is above the horizon all day. */
    alwaysUp: boolean;
    /** The object is below the horizon all day. */
    alwaysDown: boolean;
};

/** A body for the rise and set search: a solar system object or a fixed point of the J2000 sky. */
type RiseSetTarget = { id: SolarSystemId } | { position: SkyPoint };

let starSlot = 0;
const starBodies = [
    Astronomy.Body.Star1,
    Astronomy.Body.Star2,
    Astronomy.Body.Star3,
    Astronomy.Body.Star4,
    Astronomy.Body.Star5,
    Astronomy.Body.Star6,
    Astronomy.Body.Star7,
    Astronomy.Body.Star8,
];

/** Gets the Astronomy Engine body of a target; fixed points use a user-defined star slot. */
const targetBody = (target: RiseSetTarget): Astronomy.Body => {
    if ("id" in target && target.id in bodies) {
        return bodies[target.id as MajorBodyId];
    }
    const position = "position" in target ? target.position : [0, 0];
    const body = starBodies[starSlot];
    starSlot = (starSlot + 1) % starBodies.length;
    Astronomy.DefineStar(body, position[0] / 15, position[1], 1000);
    return body;
};

/**
 * Searches the rise, transit and set of an object during the 24 hours from the start.
 * The small bodies move slowly enough to be treated as fixed points at their current position.
 */
const getRiseSet = (
    target: RiseSetTarget,
    start: Date,
    place: ObserverPlace,
    smallBodyPositionAt?: SkyPoint
): RiseSetTimes => {
    const observer = makeObserver(place);
    const fixed =
        "id" in target && !(target.id in bodies) ? { position: smallBodyPositionAt ?? ([0, 0] as SkyPoint) } : target;
    const body = targetBody(fixed);
    const rise = Astronomy.SearchRiseSet(body, observer, +1, start, 1);
    const set = Astronomy.SearchRiseSet(body, observer, -1, start, 1);
    const transitEvent = Astronomy.SearchHourAngle(body, observer, 0, start);
    const transitInDay = transitEvent.time.date.getTime() - start.getTime() < 86400000;
    const transitAltitude = transitEvent.hor.altitude;
    const always = rise === null && set === null;
    return {
        rise: rise?.date ?? null,
        set: set?.date ?? null,
        transit: transitInDay ? transitEvent.time.date : null,
        transitAltitude: transitInDay ? transitAltitude : null,
        alwaysUp: always && transitAltitude > 0,
        alwaysDown: always && transitAltitude <= 0,
    };
};

/** The twilight limits: the altitude of the Sun's center in degrees. */
const twilightAltitudes = { civil: -6, nautical: -12, astronomical: -18 } as const;

type TwilightKind = keyof typeof twilightAltitudes;

/** The evening twilight ends and the morning twilight starts of a night, from the start time on. */
type NightTimes = Record<TwilightKind, { dusk: Date | null; dawn: Date | null }>;

/** Searches the evening (dusk) and the following morning (dawn) twilight times. */
const getTwilights = (start: Date, place: ObserverPlace): NightTimes => {
    const observer = makeObserver(place);
    const result = {} as NightTimes;
    for (const kind of Object.keys(twilightAltitudes) as TwilightKind[]) {
        const altitude = twilightAltitudes[kind];
        const dusk = Astronomy.SearchAltitude(Astronomy.Body.Sun, observer, -1, start, 1, altitude);
        const dawn = Astronomy.SearchAltitude(Astronomy.Body.Sun, observer, +1, dusk ?? start, 1, altitude);
        result[kind] = { dusk: dusk?.date ?? null, dawn: dawn?.date ?? null };
    }
    return result;
};

/** The sky condition by the altitude of the Sun. */
type SkyCondition = "day" | "civil" | "nautical" | "astronomical" | "night";

const getSkyCondition = (sunAltitude: number): SkyCondition => {
    if (sunAltitude > -0.833) {
        return "day";
    }
    if (sunAltitude > twilightAltitudes.civil) {
        return "civil";
    }
    if (sunAltitude > twilightAltitudes.nautical) {
        return "nautical";
    }
    if (sunAltitude > twilightAltitudes.astronomical) {
        return "astronomical";
    }
    return "night";
};

/** Gets the constellation of a J2000 sky point (its IAU abbreviation). */
const getConstellationAt = ([ra, dec]: SkyPoint) => Astronomy.Constellation(ra / 15, dec).symbol;

/** The ecliptic as a closed line of J2000 sky points. */
const getEclipticLine = (): SkyPoint[] => {
    const m = Astronomy.Rotation_ECL_EQJ().rot;
    const line: SkyPoint[] = [];
    for (let lon = 0; lon <= 360; lon += 2) {
        line.push(fromVector(rotate(m, [Math.cos(lon * degrees), Math.sin(lon * degrees), 0])));
    }
    return line;
};

export type {
    HorizontalPoint,
    NightTimes,
    ObserverPlace,
    RiseSetTarget,
    RiseSetTimes,
    SkyCondition,
    SolarSystemId,
    SolarSystemKind,
    SolarSystemObject,
    TwilightKind,
    Vector3,
};
export {
    angularDistance,
    fromVector,
    getConstellationAt,
    getEclipticLine,
    getMoonPhaseAngle,
    getRiseSet,
    getSkyCondition,
    getSolarSystem,
    getTwilights,
    majorBodyIds,
    SkyFrame,
    solarSystemIds,
    solarSystemKind,
    toVector,
};
