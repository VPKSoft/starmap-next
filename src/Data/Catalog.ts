/**
 * The bundled sky catalogs, built by `scripts/BuildSkyData.ts` from the d3-celestial data (BSD-3-Clause).
 * All coordinates are J2000 right ascension and declination in degrees.
 */
import constellationBounds from "./ConstellationBounds.json";
import constellationLines from "./ConstellationLines.json";
import constellations from "./Constellations.json";
import deepSky from "./DeepSky.json";
import starNames from "./StarNames.json";
import stars from "./Stars.json";

/** A point on the sky: [right ascension, declination] in degrees. */
type SkyPoint = [number, number];

/** A star of the Hipparcos catalog. */
type Star = {
    /** The Hipparcos number. */
    hip: number;
    ra: number;
    dec: number;
    /** The apparent visual magnitude. */
    mag: number;
    /** The B−V color index. */
    bv: number;
    /** The proper name, e.g. "Sirius". */
    name?: string;
    /** The Bayer designation, e.g. "α CMa", or the Flamsteed one, e.g. "61 Cyg". */
    designation?: string;
    /** The constellation abbreviation, e.g. "CMa". */
    constellation?: string;
};

/** A constellation. */
type Constellation = {
    /** The IAU abbreviation, e.g. "UMa". */
    id: string;
    /** The Latin name. */
    la: string;
    /** The Latin genitive, e.g. "Ursae Majoris". */
    gen: string;
    en: string;
    fi: string;
    /** 1 = large and bright, 3 = small and faint (for showing the labels by zoom). */
    rank: number;
    /** The label position. */
    pos: SkyPoint;
};

/** The deep-sky object types of the catalog. */
type DeepSkyType =
    "gg" | "g" | "s" | "s0" | "sd" | "i" | "e" | "oc" | "gc" | "dn" | "bn" | "sfr" | "rn" | "en" | "pn" | "snr";

/** A deep-sky object: a galaxy, a cluster or a nebula. */
type DeepSkyObject = {
    /** The catalog id, e.g. "M31". */
    id: string;
    /** The other designation, e.g. "NGC 224". */
    desig: string;
    en: string;
    fi: string;
    type: DeepSkyType;
    mag: number | null;
    /** The larger dimension in arc minutes. */
    size: number | null;
    pos: SkyPoint;
};

type StarName = { n?: string; b?: string; f?: string; c?: string };

const names = starNames as unknown as Record<string, StarName>;

/** The stars to magnitude 6.5, the brightest first. */
const starCatalog: Star[] = (stars as number[][]).map(([hip, ra, dec, mag, bv]) => {
    const n = names[String(hip)];
    const letter = n?.b ?? n?.f;
    return {
        hip,
        ra,
        dec,
        mag,
        bv,
        name: n?.n,
        designation: letter && n?.c ? `${letter} ${n.c}` : undefined,
        constellation: n?.c,
    };
});

/** The stars by their Hipparcos number. */
const starsByHip = new Map(starCatalog.map(s => [s.hip, s]));

/**
 * The 88 constellations, one entry per label: Serpens has two, its head (Serpens Caput) and tail (Serpens
 * Cauda), each labeled at its own place.
 */
const constellationCatalog = constellations as Constellation[];

/**
 * The constellations by their abbreviation. A constellation in parts is one entry with the Latin name the parts
 * share, e.g. "Serpens"; its label position is that of the last part.
 */
const constellationsById = new Map<string, Constellation>();
for (const c of constellationCatalog) {
    const other = constellationsById.get(c.id);
    constellationsById.set(c.id, other ? { ...c, la: c.la.split(" ")[0] } : c);
}

/** The figure lines of the constellations. */
const constellationFigures = constellationLines as unknown as Record<string, SkyPoint[][]>;

/** The IAU boundaries of the constellations. */
const constellationBoundaries = constellationBounds as unknown as Record<string, SkyPoint[][]>;

/** The Messier objects and other bright deep-sky objects. */
const deepSkyCatalog = deepSky as DeepSkyObject[];

/** Loads the Milky Way outline (five brightness levels of polygons) on demand: it is the largest catalog. */
const loadMilkyWay = async () => (await import("./MilkyWay.json")).default as unknown as SkyPoint[][][][];

/** Gets the galaxy, cluster or nebula group of a deep-sky object type. */
const deepSkyGroup = (type: DeepSkyType) => {
    switch (type) {
        case "oc":
            return "openCluster";
        case "gc":
            return "globularCluster";
        case "pn":
            return "planetaryNebula";
        case "snr":
            return "supernovaRemnant";
        case "dn":
        case "bn":
        case "sfr":
        case "rn":
        case "en":
            return "nebula";
        default:
            return "galaxy";
    }
};

type DeepSkyGroup = ReturnType<typeof deepSkyGroup>;

export type { Constellation, DeepSkyGroup, DeepSkyObject, DeepSkyType, SkyPoint, Star };
export {
    constellationBoundaries,
    constellationCatalog,
    constellationFigures,
    constellationsById,
    deepSkyCatalog,
    deepSkyGroup,
    loadMilkyWay,
    starCatalog,
    starsByHip,
};
