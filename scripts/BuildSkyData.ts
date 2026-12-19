/**
 * Builds the compact sky catalogs of `src/Data` from the d3-celestial data files (BSD-3-Clause,
 * https://github.com/ofrohn/d3-celestial): the stars to magnitude 6.5 (Hipparcos), the star names, the
 * constellations with their figure lines and IAU boundaries, the Messier and other bright deep-sky objects
 * and the Milky Way outline.
 *
 * Run `npm run build-sky-data` after updating the d3-celestial package. The output is committed, so the app
 * build does not depend on this script.
 * All coordinates are J2000 right ascension and declination in degrees (RA 0…360).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "d3-celestial", "data");
const target = join(root, "src", "Data");

type Point = [number, number];
type Feature<P, G> = { id: string | number; properties: P; geometry: G };
type Collection<P, G> = { features: Feature<P, G>[] };

const read = <T>(name: string): T => JSON.parse(readFileSync(join(source, name), "utf8")) as T;

const write = (name: string, value: unknown) => {
    const text = `${JSON.stringify(value)}\n`;
    writeFileSync(join(target, name), text);
    console.log(`${name}: ${(text.length / 1024).toFixed(0)} KiB`);
};

/** Rounds a number to the decimals. */
const round = (value: number, decimals: number) => {
    const f = 10 ** decimals;
    return Math.round(value * f) / f;
};

/** Converts a d3-celestial longitude (−180…180) to a right ascension (0…360). */
const toRa = (lon: number) => (lon < 0 ? lon + 360 : lon);

const point = ([lon, lat]: Point, decimals = 4): Point => [round(toRa(lon), decimals), round(lat, decimals)];

/** The limiting magnitude of the bundled stars. */
const starMagnitudeLimit = 6.5;

mkdirSync(target, { recursive: true });

// Stars: [hip, ra, dec, mag, b−v], sorted brightest first so drawing can stop at the magnitude limit.
const stars = read<Collection<{ mag: number; bv: string }, { coordinates: Point }>>("stars.6.json")
    .features.filter(f => f.properties.mag <= starMagnitudeLimit)
    .map(f => {
        const [ra, dec] = point(f.geometry.coordinates);
        const bv = Number.parseFloat(f.properties.bv);
        return [Number(f.id), ra, dec, round(f.properties.mag, 2), Number.isFinite(bv) ? round(bv, 2) : 0.6];
    })
    .sort((a, b) => a[3] - b[3]);
write("Stars.json", stars);

// Star names of the bundled stars: proper name, Bayer letter, Flamsteed number and the constellation.
const starIds = new Set(stars.map(s => String(s[0])));
const starNames: Record<string, { n?: string; b?: string; f?: string; c?: string }> = {};
for (const [hip, n] of Object.entries(
    read<Record<string, { name: string; bayer: string; flam: string; c: string }>>("starnames.json")
)) {
    if (starIds.has(hip) && (n.name || n.bayer || n.flam)) {
        starNames[hip] = {
            ...(n.name ? { n: n.name } : {}),
            ...(n.bayer ? { b: n.bayer } : {}),
            ...(n.flam ? { f: n.flam } : {}),
            c: n.c,
        };
    }
}
write("StarNames.json", starNames);

// Constellations: the names (English, Latin, Finnish), the genitive, the label position and the rank (1 = large).
const constellations = read<
    Collection<{ name: string; gen: string; rank: string; en: string; fi: string }, { coordinates: Point }>
>("constellations.json").features.map(f => ({
    id: f.id,
    la: f.properties.name,
    gen: f.properties.gen,
    en: f.properties.en,
    fi: f.properties.fi,
    rank: Number(f.properties.rank),
    pos: point(f.geometry.coordinates, 2),
}));
write("Constellations.json", constellations);

// Constellation figures: line strings per constellation. Serpens comes as two features (Caput and Cauda).
const lines: Record<string, Point[][]> = {};
for (const f of read<Collection<unknown, { coordinates: Point[][] }>>("constellations.lines.json").features) {
    const id = String(f.id);
    lines[id] = [...(lines[id] ?? []), ...f.geometry.coordinates.map(line => line.map(p => point(p)))];
}
write("ConstellationLines.json", lines);

// The IAU constellation boundaries as polygons (one ring each; Serpens has two parts).
const bounds: Record<string, Point[][]> = {};
for (const f of read<Collection<unknown, { type: string; coordinates: Point[][] | Point[][][] }>>(
    "constellations.bounds.json"
).features) {
    const rings =
        f.geometry.type === "MultiPolygon"
            ? (f.geometry.coordinates as Point[][][]).flat()
            : (f.geometry.coordinates as Point[][]);
    const id = String(f.id);
    bounds[id] = [...(bounds[id] ?? []), ...rings.map(ring => ring.map(p => point(p, 3)))];
}
write("ConstellationBounds.json", bounds);

// Deep-sky objects: the Messier catalog and the hand-picked bright objects, with English and Finnish names.
type DsoProperties = { name?: string; desig: string; alt?: string; type: string; mag: number; dim: string };
const dsoNames = read<Record<string, { name: string; fi?: string }>>("dsonames.json");
const dsos = new Map<string, object>();
const addDso = (f: Feature<DsoProperties, { coordinates: Point }>) => {
    const id = String(f.id);
    if (dsos.has(id)) {
        return;
    }
    const names = dsoNames[id] ?? dsoNames[f.properties.desig];
    const en = names?.name || f.properties.alt || "";
    const dimensions = f.properties.dim.split("x").map(Number.parseFloat);
    dsos.set(id, {
        id,
        desig: f.properties.desig,
        en,
        fi: names?.fi || en,
        type: f.properties.type,
        mag: f.properties.mag >= 99 ? null : f.properties.mag,
        size: Number.isFinite(dimensions[0]) ? dimensions[0] : null,
        pos: point(f.geometry.coordinates, 3),
    });
};
for (const f of read<Collection<DsoProperties, { coordinates: Point }>>("messier.json").features) {
    addDso(f);
}
for (const f of read<Collection<DsoProperties, { coordinates: Point }>>("dsos.bright.json").features) {
    addDso(f);
}
write("DeepSky.json", [...dsos.values()]);

// The Milky Way: the five brightness levels as polygons, coordinates rounded to 0.1° (enough at map scale).
const milkyWay = read<Collection<unknown, { coordinates: Point[][][] }>>("mw.json").features.map(f =>
    f.geometry.coordinates.map(polygon =>
        polygon.map(ring => {
            const out: Point[] = [];
            for (const p of ring) {
                const q: Point = [round(p[0], 1), round(p[1], 1)];
                const last = out.at(-1);
                if (!last || last[0] !== q[0] || last[1] !== q[1]) {
                    out.push(q);
                }
            }
            return out;
        })
    )
);
write("MilkyWay.json", milkyWay);
