/**
 * The objects that can be picked on the map and their common description: the name, the kind and the J2000
 * position, whatever catalog they come from.
 */
import type { SolarSystemId, SolarSystemObject } from "../Astronomy/Sky.ts";
import {
    type Constellation,
    constellationsById,
    type DeepSkyObject,
    deepSkyCatalog,
    type SkyPoint,
    type Star,
    starsByHip,
} from "../Data/Catalog.ts";

/** A reference to an object on the map. */
type SkyObjectRef =
    | { type: "solar"; id: SolarSystemId }
    | { type: "star"; hip: number }
    | { type: "dso"; id: string }
    | { type: "constellation"; id: string };

/** A resolved object: the reference with the catalog data. */
type ResolvedObject =
    | { ref: Extract<SkyObjectRef, { type: "solar" }>; position: SkyPoint; solar: SolarSystemObject }
    | { ref: Extract<SkyObjectRef, { type: "star" }>; position: SkyPoint; star: Star }
    | { ref: Extract<SkyObjectRef, { type: "dso" }>; position: SkyPoint; dso: DeepSkyObject }
    | { ref: Extract<SkyObjectRef, { type: "constellation" }>; position: SkyPoint; constellation: Constellation };

const deepSkyById = new Map(deepSkyCatalog.map(d => [d.id, d]));

/** Gets a value indicating whether two references point to the same object. */
const sameObject = (a: SkyObjectRef | null | undefined, b: SkyObjectRef | null | undefined) => {
    if (!a || !b || a.type !== b.type) {
        return false;
    }
    switch (a.type) {
        case "star":
            return a.hip === (b as typeof a).hip;
        default:
            return a.id === (b as typeof a).id;
    }
};

/** A stable text key of a reference, e.g. `star:32349`. */
const objectKey = (ref: SkyObjectRef) => `${ref.type}:${ref.type === "star" ? ref.hip : ref.id}`;

/** Parses a key made by {@link objectKey}. */
const parseObjectKey = (key: string): SkyObjectRef | null => {
    const [type, id] = key.split(":", 2);
    switch (type) {
        case "solar":
            return { type, id: id as SolarSystemId };
        case "star":
            return Number.isFinite(Number(id)) ? { type, hip: Number(id) } : null;
        case "dso":
        case "constellation":
            return { type, id };
        default:
            return null;
    }
};

/** Resolves a reference with the current solar system positions; `null` if the object is unknown. */
const resolveObject = (ref: SkyObjectRef, solarSystem: SolarSystemObject[]): ResolvedObject | null => {
    switch (ref.type) {
        case "solar": {
            const solar = solarSystem.find(o => o.id === ref.id);
            return solar ? { ref, position: solar.position, solar } : null;
        }
        case "star": {
            const star = starsByHip.get(ref.hip);
            return star ? { ref, position: [star.ra, star.dec], star } : null;
        }
        case "dso": {
            const dso = deepSkyById.get(ref.id);
            return dso ? { ref, position: dso.pos, dso } : null;
        }
        case "constellation": {
            const constellation = constellationsById.get(ref.id);
            return constellation ? { ref, position: constellation.pos, constellation } : null;
        }
    }
};

export type { ResolvedObject, SkyObjectRef };
export { deepSkyById, objectKey, parseObjectKey, resolveObject, sameObject };
