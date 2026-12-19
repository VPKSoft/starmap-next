/**
 * The solar system seen from outside: the heliocentric positions and orbits of the planets, the dwarf planets and
 * the minor bodies in the J2000 ecliptic frame, and the physical and orbital facts of each body.
 *
 * The Sun, the planets and Pluto come from Astronomy Engine (VSOP87 and its Pluto model); the other dwarf planets
 * and the minor bodies from their Keplerian orbits of the JPL Small-Body Database (see `SmallBodies.ts`).
 */
import * as Astronomy from "astronomy-engine";
import type { SolarSystemKind } from "./Sky.ts";
import { type OrbitalElements, type SmallBodyId, smallBodyElements } from "./SmallBodies.ts";

const degrees = Math.PI / 180;

/** A vector in the J2000 ecliptic frame (AU): x toward the vernal equinox, z toward the north ecliptic pole. */
type EclipticVector = [number, number, number];

/** The planets in their order from the Sun. */
const orreryPlanetIds = ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune"] as const;

/** The dwarf planets: the five of the IAU and the four large candidates of the map. */
const orreryDwarfPlanetIds = [
    "ceres",
    "pluto",
    "orcus",
    "haumea",
    "quaoar",
    "makemake",
    "gonggong",
    "eris",
    "sedna",
] as const;

/** The large asteroids and the centaur Chiron. */
const orreryMinorBodyIds = ["vesta", "pallas", "juno", "chiron"] as const;

type OrreryPlanetId = (typeof orreryPlanetIds)[number];
type OrreryDwarfPlanetId = (typeof orreryDwarfPlanetIds)[number];
type OrreryMinorBodyId = (typeof orreryMinorBodyIds)[number];

/** A body of the solar system view. */
type OrreryBodyId = "sun" | OrreryPlanetId | OrreryDwarfPlanetId | OrreryMinorBodyId;

/** The groups of the bodies orbiting the Sun. */
type OrreryGroup = "planets" | "dwarfPlanets" | "minorBodies";

const orreryGroups: Record<OrreryGroup, readonly OrreryBodyId[]> = {
    planets: orreryPlanetIds,
    dwarfPlanets: orreryDwarfPlanetIds,
    minorBodies: orreryMinorBodyIds,
};

/** Every body of the view, the Sun first. */
const orreryBodyIds: readonly OrreryBodyId[] = [
    "sun",
    ...orreryPlanetIds,
    ...orreryDwarfPlanetIds,
    ...orreryMinorBodyIds,
];

const isOrreryBodyId = (value: unknown): value is OrreryBodyId =>
    typeof value === "string" && (orreryBodyIds as readonly string[]).includes(value);

/** The bodies whose positions come from Astronomy Engine. */
const engineBodies: Partial<Record<OrreryBodyId, Astronomy.Body>> = {
    sun: Astronomy.Body.Sun,
    mercury: Astronomy.Body.Mercury,
    venus: Astronomy.Body.Venus,
    earth: Astronomy.Body.Earth,
    mars: Astronomy.Body.Mars,
    jupiter: Astronomy.Body.Jupiter,
    saturn: Astronomy.Body.Saturn,
    uranus: Astronomy.Body.Uranus,
    neptune: Astronomy.Body.Neptune,
    pluto: Astronomy.Body.Pluto,
};

/** The size and the shape of an orbit: the semi-major axis (AU), the eccentricity and the inclination (degrees). */
type OrbitShape = { a: number; e: number; i: number };

/** The mean J2000 orbits of the planets and Pluto (Standish, JPL "Keplerian Elements for Approximate Positions"). */
const planetOrbits: Partial<Record<OrreryBodyId, OrbitShape>> = {
    mercury: { a: 0.38709927, e: 0.20563593, i: 7.00497902 },
    venus: { a: 0.72333566, e: 0.00677672, i: 3.39467605 },
    earth: { a: 1.00000261, e: 0.01671123, i: 0 },
    mars: { a: 1.52371034, e: 0.0933941, i: 1.84969142 },
    jupiter: { a: 5.202887, e: 0.04838624, i: 1.30439695 },
    saturn: { a: 9.53667594, e: 0.05386179, i: 2.48599187 },
    uranus: { a: 19.18916464, e: 0.04725744, i: 0.77263783 },
    neptune: { a: 30.06992276, e: 0.00859048, i: 1.77004347 },
    pluto: { a: 39.48211675, e: 0.2488273, i: 17.14001206 },
};

/**
 * The physical facts of a body (NASA planetary fact sheets, JPL): the mean radius (km), the mass (kg) and the
 * sidereal rotation period (hours, negative for a retrograde rotation), where they are known.
 */
type PhysicalFacts = { radius: number; mass?: number; rotation?: number };

const physicalFacts: Record<OrreryBodyId, PhysicalFacts> = {
    sun: { radius: 695700, mass: 1.98847e30, rotation: 609.12 },
    mercury: { radius: 2439.7, mass: 3.3011e23, rotation: 1407.6 },
    venus: { radius: 6051.8, mass: 4.8675e24, rotation: -5832.5 },
    earth: { radius: 6371.0, mass: 5.9722e24, rotation: 23.9345 },
    mars: { radius: 3389.5, mass: 6.4171e23, rotation: 24.6229 },
    jupiter: { radius: 69911, mass: 1.89819e27, rotation: 9.925 },
    saturn: { radius: 58232, mass: 5.6834e26, rotation: 10.656 },
    uranus: { radius: 25362, mass: 8.6813e25, rotation: -17.24 },
    neptune: { radius: 24622, mass: 1.02413e26, rotation: 16.11 },
    ceres: { radius: 469.7, mass: 9.3839e20, rotation: 9.074 },
    pluto: { radius: 1188.3, mass: 1.303e22, rotation: -153.2928 },
    orcus: { radius: 455, mass: 6.32e20 },
    haumea: { radius: 780, mass: 4.006e21, rotation: 3.9155 },
    quaoar: { radius: 545, mass: 1.2e21, rotation: 17.68 },
    makemake: { radius: 715, mass: 3.1e21, rotation: 22.83 },
    gonggong: { radius: 615, mass: 1.75e21 },
    eris: { radius: 1163, mass: 1.6466e22, rotation: 378.9 },
    sedna: { radius: 500, rotation: 10.27 },
    vesta: { radius: 262.7, mass: 2.59076e20, rotation: 5.342 },
    pallas: { radius: 256, mass: 2.04e20, rotation: 7.8132 },
    juno: { radius: 127, mass: 2.67e19, rotation: 7.21 },
    chiron: { radius: 103, rotation: 5.918 },
};

/** The kind of a body for its type text. */
const orreryKind = (id: OrreryBodyId): SolarSystemKind => {
    if (id === "sun") {
        return "sun";
    }
    if ((orreryPlanetIds as readonly string[]).includes(id)) {
        return "planet";
    }
    if ((orreryDwarfPlanetIds as readonly string[]).includes(id)) {
        return "dwarfPlanet";
    }
    return id === "chiron" ? "centaur" : "asteroid";
};

/** The group of a body orbiting the Sun; `null` for the Sun. */
const orreryGroup = (id: OrreryBodyId): OrreryGroup | null =>
    (Object.keys(orreryGroups) as OrreryGroup[]).find(g => orreryGroups[g].includes(id)) ?? null;

const isSmallBody = (id: OrreryBodyId): id is OrreryBodyId & SmallBodyId => id in smallBodyElements;

/** The Gaussian gravitational constant (radians per day). */
const gaussK = 0.01720209895;

/** Solves Kepler's equation E − e sin E = M for the eccentric anomaly (radians). */
const eccentricAnomaly = (e: number, meanAnomaly: number) => {
    const m = Math.atan2(Math.sin(meanAnomaly), Math.cos(meanAnomaly));
    let E = e < 0.8 ? m : Math.PI * Math.sign(m || 1);
    for (let k = 0; k < 50; k++) {
        const delta = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
        E -= delta;
        if (Math.abs(delta) < 1e-12) {
            break;
        }
    }
    return E;
};

/** Turns a point of the orbital plane (x toward the perihelion) into the ecliptic frame. */
const orbitToEcliptic = (el: OrbitalElements, x: number, y: number): EclipticVector => {
    const cw = Math.cos(el.w * degrees);
    const sw = Math.sin(el.w * degrees);
    const cn = Math.cos(el.node * degrees);
    const sn = Math.sin(el.node * degrees);
    const ci = Math.cos(el.i * degrees);
    const si = Math.sin(el.i * degrees);
    return [
        (cn * cw - sn * sw * ci) * x + (-cn * sw - sn * cw * ci) * y,
        (sn * cw + cn * sw * ci) * x + (-sn * sw + cn * cw * ci) * y,
        sw * si * x + cw * si * y,
    ];
};

/** The point of a Keplerian orbit at an eccentric anomaly (radians). */
const orbitPoint = (el: OrbitalElements, E: number) =>
    orbitToEcliptic(el, el.a * (Math.cos(E) - el.e), el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E));

/** The heliocentric position of a body on a Keplerian orbit at the Julian ephemeris day. */
const keplerPosition = (el: OrbitalElements, jde: number) =>
    orbitPoint(el, eccentricAnomaly(el.e, (gaussK / (el.a * Math.sqrt(el.a))) * (jde - el.tp)));

let eqjToEcl: Astronomy.RotationMatrix | null = null;

/** The heliocentric J2000 ecliptic position of a body of Astronomy Engine. */
const enginePosition = (body: Astronomy.Body, time: Astronomy.AstroTime): EclipticVector => {
    eqjToEcl ??= Astronomy.Rotation_EQJ_ECL();
    const v = Astronomy.RotateVector(eqjToEcl, Astronomy.HelioVector(body, time));
    return [v.x, v.y, v.z];
};

/** The Julian ephemeris day of a time. */
const julianEphemerisDay = (time: Astronomy.AstroTime) => 2451545 + time.tt;

/**
 * Calculates the heliocentric J2000 ecliptic positions of the bodies at the time.
 * @param date The time.
 * @param ids The bodies; all by default.
 */
const getOrreryPositions = (date: Date, ids: readonly OrreryBodyId[] = orreryBodyIds) => {
    const time = Astronomy.MakeTime(date);
    const jde = julianEphemerisDay(time);
    const result = new Map<OrreryBodyId, EclipticVector>();
    for (const id of ids) {
        const body = engineBodies[id];
        if (body !== undefined) {
            result.set(id, enginePosition(body, time));
        } else if (isSmallBody(id)) {
            result.set(id, keplerPosition(smallBodyElements[id], jde));
        }
    }
    return result;
};

/** The size and the shape of the orbit of a body; `null` for the Sun. */
const getOrbitShape = (id: OrreryBodyId): OrbitShape | null => {
    if (isSmallBody(id)) {
        const { a, e, i } = smallBodyElements[id];
        return { a, e, i };
    }
    return planetOrbits[id] ?? null;
};

/** The orbital period of a body in years (Kepler's third law). */
const orbitalPeriodYears = (a: number) => a * Math.sqrt(a);

const orbitCache = new Map<string, EclipticVector[]>();

/**
 * Gets the orbit of a body as a closed line of heliocentric ecliptic points (AU); `null` for the Sun. The orbits
 * of the planets and Pluto are traced along one period from the time (they change slowly, so the traces are kept
 * for decades); the others are the ellipses of their elements.
 */
const getOrbitLine = (id: OrreryBodyId, date: Date): EclipticVector[] | null => {
    if (isSmallBody(id)) {
        const cached = orbitCache.get(id);
        if (cached) {
            return cached;
        }
        const el = smallBodyElements[id];
        // More points near the perihelion of an eccentric orbit come from even steps of the eccentric anomaly.
        const count = el.e > 0.5 ? 360 : 240;
        const line = Array.from({ length: count + 1 }, (_, k) => orbitPoint(el, (2 * Math.PI * k) / count));
        orbitCache.set(id, line);
        return line;
    }
    const body = engineBodies[id];
    const shape = planetOrbits[id];
    if (body === undefined || !shape) {
        return null;
    }
    const decade = Math.round(date.getUTCFullYear() / 10);
    const key = `${id}|${decade}`;
    const cached = orbitCache.get(key);
    if (cached) {
        return cached;
    }
    const days = orbitalPeriodYears(shape.a) * 365.25636;
    const start = Astronomy.MakeTime(new Date(Date.UTC(decade * 10, 0, 1)));
    const count = 240;
    const line = Array.from({ length: count + 1 }, (_, k) => enginePosition(body, start.AddDays((days * k) / count)));
    orbitCache.set(key, line);
    return line;
};

/** The gravitational constant (m³ kg⁻¹ s⁻²). */
const gravitationalConstant = 6.6743e-11;

/** The heliocentric gravitational constant (m³ s⁻²). */
const sunGm = 1.32712440018e20;

const metersPerAu = 149597870700;

/** The facts of a body at a time. */
type OrreryFacts = {
    id: OrreryBodyId;
    kind: SolarSystemKind;
    /** The mean radius (km). */
    radius: number;
    /** The mass (kg), if known. */
    mass?: number;
    /** The volume (km³). */
    volume: number;
    /** The mean density (kg/m³), if the mass is known. */
    density?: number;
    /** The surface gravity (m/s²), if the mass is known. */
    gravity?: number;
    /** The escape velocity (km/s), if the mass is known. */
    escapeVelocity?: number;
    /** The sidereal rotation period (hours, negative for a retrograde rotation), if known. */
    rotation?: number;
    /** The orbit; missing for the Sun. */
    orbit?: OrbitShape & {
        perihelion: number;
        aphelion: number;
        /** The orbital period (years). */
        period: number;
    };
    /** The distance from the Sun at the time (AU). */
    sunDistance: number;
    /** The distance from the Earth at the time (AU); 0 for the Earth. */
    earthDistance: number;
    /** The orbital speed at the time (km/s); missing for the Sun. */
    speed?: number;
    /** The heliocentric ecliptic longitude and latitude at the time (degrees); missing for the Sun. */
    longitude?: number;
    latitude?: number;
};

/** Calculates the facts of a body with the positions of the time from {@link getOrreryPositions}. */
const getOrreryFacts = (id: OrreryBodyId, positions: Map<OrreryBodyId, EclipticVector>): OrreryFacts => {
    const physical = physicalFacts[id];
    const radiusM = physical.radius * 1000;
    const volume = (4 / 3) * Math.PI * physical.radius ** 3;
    const gm = physical.mass ? physical.mass * gravitationalConstant : undefined;
    const position = positions.get(id) ?? [0, 0, 0];
    const earth = positions.get("earth") ?? [0, 0, 0];
    const sunDistance = Math.hypot(...position);
    const shape = getOrbitShape(id);
    let longitude: number | undefined;
    if (shape) {
        longitude = Math.atan2(position[1], position[0]) / degrees;
        if (longitude < 0) {
            longitude += 360;
        }
    }
    return {
        id,
        kind: orreryKind(id),
        radius: physical.radius,
        mass: physical.mass,
        volume,
        density: physical.mass ? physical.mass / (volume * 1e9) : undefined,
        gravity: gm ? gm / (radiusM * radiusM) : undefined,
        escapeVelocity: gm ? Math.sqrt((2 * gm) / radiusM) / 1000 : undefined,
        rotation: physical.rotation,
        orbit: shape
            ? {
                  ...shape,
                  perihelion: shape.a * (1 - shape.e),
                  aphelion: shape.a * (1 + shape.e),
                  period: orbitalPeriodYears(shape.a),
              }
            : undefined,
        sunDistance,
        earthDistance: Math.hypot(position[0] - earth[0], position[1] - earth[1], position[2] - earth[2]),
        // The vis-viva equation.
        speed: shape
            ? Math.sqrt(sunGm * (2 / (sunDistance * metersPerAu) - 1 / (shape.a * metersPerAu))) / 1000
            : undefined,
        longitude,
        latitude: shape && sunDistance > 0 ? Math.asin(position[2] / sunDistance) / degrees : undefined,
    };
};

export type { EclipticVector, OrbitShape, OrreryBodyId, OrreryFacts, OrreryGroup };
export {
    getOrbitLine,
    getOrbitShape,
    getOrreryFacts,
    getOrreryPositions,
    isOrreryBodyId,
    orreryBodyIds,
    orreryGroup,
    orreryGroups,
    orreryKind,
};
