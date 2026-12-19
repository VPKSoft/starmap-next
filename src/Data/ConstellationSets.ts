/**
 * Named sets of constellations to browse the constellations by: the hemispheres, the ones that rise at the
 * place, Ptolemy's constellations of the Almagest and the eight constellation families of Donald H. Menzel
 * (A Field Guide to the Stars and Planets), which together hold all 88.
 */
import { getConstellationShape, isConstellationVisibleAt } from "../Map/ConstellationGeometry.ts";
import { constellationCatalog } from "./Catalog.ts";

/** The id of a constellation set; its name is the `constellationSets.<id>` text. */
type ConstellationSetId =
    | "all"
    | "visible"
    | "northern"
    | "southern"
    | "ptolemy"
    | "ursaMajor"
    | "zodiac"
    | "perseus"
    | "hercules"
    | "orion"
    | "heavenlyWaters"
    | "bayer"
    | "laCaille";

/** The group of a set in the set picker. */
type ConstellationSetGroup = "general" | "history" | "families";

/** A set of constellations. */
type ConstellationSet = {
    id: ConstellationSetId;
    group: ConstellationSetGroup;
    /** Gets the abbreviations of the constellations in the set for the latitude of the place. */
    ids: (latitude: number) => string[];
};

/** The 88 abbreviations; the catalog has Serpens twice, as its head (Caput) and tail (Cauda). */
const allIds = [...new Set(constellationCatalog.map(c => c.id))];

/** A set with a fixed list of constellations. */
const fixed = (id: ConstellationSetId, group: ConstellationSetGroup, list: string): ConstellationSet => {
    const ids = list.split(" ");
    return { id, group, ids: () => ids };
};

/** A set of the constellations that pass a test. */
const filtered = (
    id: ConstellationSetId,
    group: ConstellationSetGroup,
    test: (id: string, latitude: number) => boolean
): ConstellationSet => ({ id, group, ids: latitude => allIds.filter(c => test(c, latitude)) });

const centerDeclination = (id: string) => getConstellationShape(id)?.center[1] ?? 0;

/** The constellation sets in the order of the set picker. */
const constellationSets: ConstellationSet[] = [
    { id: "all", group: "general", ids: () => allIds },
    filtered("visible", "general", isConstellationVisibleAt),
    filtered("northern", "general", id => centerDeclination(id) >= 0),
    filtered("southern", "general", id => centerDeclination(id) < 0),
    // The 48 of the Almagest; Argo Navis is the modern Carina, Puppis and Vela.
    fixed(
        "ptolemy",
        "history",
        "And Aql Aqr Ara Ari Aur Boo Cnc CMa CMi Cap Car Cas Cen Cep Cet CrA CrB Crt Crv Cyg Del Dra Equ Eri Gem " +
            "Her Hya Leo Lep Lib Lup Lyr Oph Ori Peg Per Psc PsA Pup Sge Sgr Sco Ser Tau Tri UMa UMi Vel Vir"
    ),
    fixed("ursaMajor", "families", "UMa UMi Dra CVn Boo Com CrB Cam Lyn LMi"),
    fixed("zodiac", "families", "Ari Tau Gem Cnc Leo Vir Lib Sco Sgr Cap Aqr Psc"),
    fixed("perseus", "families", "Cas Cep And Per Peg Cet Aur Lac Tri"),
    fixed("hercules", "families", "Her Sge Aql Lyr Cyg Vul Hya Sex Crt Crv Oph Ser Sct Cen Lup CrA Ara TrA Cru"),
    fixed("orion", "families", "Ori CMa CMi Mon Lep"),
    fixed("heavenlyWaters", "families", "Del Equ Eri PsA Car Pup Vel Pyx Col"),
    fixed("bayer", "families", "Hyi Dor Vol Aps Pav Gru Phe Tuc Ind Cha Mus"),
    fixed("laCaille", "families", "Ant Cae Cir For Hor Men Mic Nor Oct Pic Ret Scl Tel"),
];

const constellationSetsById = new Map(constellationSets.map(s => [s.id, s]));

/** Gets a value indicating whether the value is a constellation set id. */
const isConstellationSetId = (value: unknown): value is ConstellationSetId =>
    constellationSetsById.has(value as ConstellationSetId);

/** Gets the family (Menzel) of a constellation. */
const constellationFamily = (id: string) =>
    constellationSets.find(s => s.group === "families" && s.ids(0).includes(id))?.id ?? null;

export type { ConstellationSet, ConstellationSetGroup, ConstellationSetId };
export { constellationFamily, constellationSets, constellationSetsById, isConstellationSetId };
