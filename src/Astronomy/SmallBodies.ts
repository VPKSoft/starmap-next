/**
 * Dwarf planets, large asteroids and a centaur from their osculating orbital elements (J2000 ecliptic) of the
 * JPL Small-Body Database (https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html), the same bodies and elements as in
 * the original StarMap2D. The positions come from the Keplerian orbit of astronomia (Meeus, Astronomical
 * Algorithms, chapter 33) with the VSOP87 Earth; they are good to a fraction of a degree for some years around
 * the epoch (2022-01-21), which is plenty for a sky map.
 */

import earthSeries from "astronomia/data/vsop87Bearth";
import * as elliptic from "astronomia/elliptic";
import * as kepler from "astronomia/kepler";
import { Planet, type PlanetSeries } from "astronomia/planetposition";

/** The orbital elements of a small body: angles in degrees, the perihelion time as a Julian ephemeris day. */
type OrbitalElements = {
    /** Semi-major axis (AU). */
    a: number;
    /** Eccentricity. */
    e: number;
    /** Inclination to the J2000 ecliptic. */
    i: number;
    /** Argument of the perihelion. */
    w: number;
    /** Longitude of the ascending node. */
    node: number;
    /** Time of the perihelion passage (JDE). */
    tp: number;
    /** Absolute magnitude H. */
    h: number;
    /** Slope parameter G of the H-G magnitude system. */
    g: number;
};

/** The small bodies on the map. */
const smallBodyIds = [
    "ceres",
    "pallas",
    "juno",
    "vesta",
    "chiron",
    "orcus",
    "haumea",
    "quaoar",
    "makemake",
    "gonggong",
    "eris",
    "sedna",
] as const;

type SmallBodyId = (typeof smallBodyIds)[number];

/** JPL SBDB elements, epoch JD 2459600.5 (2022-01-21 TDB). */
const smallBodyElements: Record<SmallBodyId, OrbitalElements> = {
    ceres: {
        a: 2.766043062222408,
        e: 0.07582276595896797,
        i: 10.59338616262872,
        w: 73.63703979153577,
        node: 80.26859547732911,
        tp: 2459920.80439393,
        h: 3.34,
        g: 0.12,
    },
    pallas: {
        a: 2.771106905653514,
        e: 0.2299929743044128,
        i: 34.92530443013783,
        w: 310.6972479100214,
        node: 172.9165730682058,
        tp: 2460010.12223585,
        h: 4.11,
        g: 0.11,
    },
    juno: {
        a: 2.668791059736416,
        e: 0.2568870154103846,
        i: 12.99185572265956,
        w: 247.9417261893294,
        node: 169.8477991708865,
        tp: 2460037.10726345,
        h: 5.18,
        g: 0.32,
    },
    vesta: {
        a: 2.361266458114362,
        e: 0.08823417531213737,
        i: 7.141717168552266,
        w: 151.0909385501822,
        node: 103.8039247181175,
        tp: 2459574.61412845,
        h: 3.25,
        g: 0.32,
    },
    chiron: {
        a: 13.70695392054987,
        e: 0.3766452224400019,
        i: 6.924915441061916,
        w: 339.6211704482337,
        node: 209.2887997936708,
        tp: 2468621.07369478,
        h: 5.8,
        g: 0.15,
    },
    orcus: {
        a: 39.09771828840471,
        e: 0.2293187662064105,
        i: 20.57910141624415,
        w: 72.96730132393112,
        node: 268.6646722294771,
        tp: 2503419.78178439,
        h: 2.2,
        g: 0.15,
    },
    haumea: {
        a: 42.99174275360999,
        e: 0.1989259118299011,
        i: 28.21247549329155,
        w: 239.7142658841597,
        node: 122.1260181381822,
        tp: 2499960.28254709,
        h: 0.2,
        g: 0.15,
    },
    quaoar: {
        a: 43.54596239720973,
        e: 0.04136496390059789,
        i: 7.991017167951827,
        w: 152.9024722797061,
        node: 189.0617700349773,
        tp: 2477724.37504718,
        h: 2.4,
        g: 0.15,
    },
    makemake: {
        a: 45.28012069603869,
        e: 0.1653844023888644,
        i: 29.00208051909517,
        w: 295.2063755887006,
        node: 79.47665085889463,
        tp: 2407972.18490634,
        h: -0.2,
        g: 0.15,
    },
    gonggong: {
        a: 67.42840417547148,
        e: 0.4979496579281204,
        i: 30.60574134546534,
        w: 207.523240463533,
        node: 336.8596602030082,
        tp: 2399112.95810796,
        h: 1.6,
        g: 0.15,
    },
    eris: {
        a: 68.067982347956,
        e: 0.4325369238160404,
        i: 43.84483111192672,
        w: 151.2967172284478,
        node: 36.03492459560232,
        tp: 2546498.39695897,
        h: -1.2,
        g: 0.15,
    },
    sedna: {
        a: 510.3561263112496,
        e: 0.8503603897311801,
        i: 11.93112319620501,
        w: 311.0197866418557,
        node: 144.2114501747823,
        tp: 2479157.74404511,
        h: 1.5,
        g: 0.15,
    },
};

const degrees = Math.PI / 180;

/** The Gaussian gravitational constant (radians per day), Meeus 33.6. */
const gaussK = 0.01720209895;

let earth: Planet | null = null;

const getEarth = () => {
    earth ??= new Planet(earthSeries as PlanetSeries);
    return earth;
};

const orbits = new Map<SmallBodyId, elliptic.Elements>();

const getOrbit = (id: SmallBodyId) => {
    let orbit = orbits.get(id);
    if (!orbit) {
        const e = smallBodyElements[id];
        orbit = new elliptic.Elements(e.a, e.e, e.i * degrees, e.w * degrees, e.node * degrees, e.tp);
        orbits.set(id, orbit);
    }
    return orbit;
};

/** The heliocentric distance of the body (AU) at the Julian ephemeris day. */
const heliocentricDistance = (e: OrbitalElements, jde: number) => {
    const n = gaussK / e.a / Math.sqrt(e.a);
    const anomaly = n * (jde - e.tp);
    let eccentricAnomaly: number;
    try {
        eccentricAnomaly = kepler.kepler2b(e.e, anomaly, 15);
    } catch {
        eccentricAnomaly = kepler.kepler3(e.e, anomaly);
    }
    return kepler.radius(eccentricAnomaly, e.e, e.a);
};

/** The position of a small body as seen from the Earth's center. */
type SmallBodyPosition = {
    /** J2000 right ascension in degrees. */
    ra: number;
    /** J2000 declination in degrees. */
    dec: number;
    /** The distance from the Earth (AU). */
    distance: number;
    /** The distance from the Sun (AU). */
    sunDistance: number;
    /** The angle Sun–Earth–body in degrees. */
    elongation: number;
    /** The angle Sun–body–Earth in degrees. */
    phaseAngle: number;
    /** The apparent visual magnitude (H-G system). */
    magnitude: number;
};

/**
 * Calculates the astrometric J2000 position of a small body.
 * @param id The body.
 * @param jde The Julian ephemeris day (TT).
 * @param earthSunDistance The distance of the Earth from the Sun at the time (AU).
 */
const smallBodyPosition = (id: SmallBodyId, jde: number, earthSunDistance: number): SmallBodyPosition => {
    const e = smallBodyElements[id];
    const coord = getOrbit(id).position(jde, getEarth());
    const r = heliocentricDistance(e, jde);
    const psi = coord.elongation;
    const big = earthSunDistance;
    // The law of cosines in the Sun–Earth–body triangle gives the distance from the Earth.
    const delta = big * Math.cos(psi) + Math.sqrt(Math.max(0, r * r - big * big * Math.sin(psi) ** 2));
    const cosPhase = Math.min(1, Math.max(-1, (r * r + delta * delta - big * big) / (2 * r * delta)));
    const phase = Math.acos(cosPhase);
    // The H-G magnitude system (Bowell et al. 1989).
    const phi1 = Math.exp(-3.33 * Math.tan(phase / 2) ** 0.63);
    const phi2 = Math.exp(-1.87 * Math.tan(phase / 2) ** 1.22);
    const magnitude =
        e.h + 5 * Math.log10(r * delta) - 2.5 * Math.log10((1 - e.g) * phi1 + e.g * phi2 || Number.EPSILON);
    let ra = coord.ra / degrees;
    if (ra < 0) {
        ra += 360;
    }
    return {
        ra,
        dec: coord.dec / degrees,
        distance: delta,
        sunDistance: r,
        elongation: psi / degrees,
        phaseAngle: phase / degrees,
        magnitude,
    };
};

export type { OrbitalElements, SmallBodyId, SmallBodyPosition };
export { smallBodyElements, smallBodyIds, smallBodyPosition };
