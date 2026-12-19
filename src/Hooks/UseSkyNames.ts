import * as React from "react";
import { useTranslation } from "react-i18next";
import type { SolarSystemId, SolarSystemKind } from "../Astronomy/Sky.ts";
import { constellationsById, type DeepSkyGroup, deepSkyGroup } from "../Data/Catalog.ts";
import type { ResolvedObject } from "../Map/SkyObjects.ts";
import { deepSkyById } from "../Map/SkyObjects.ts";
import type { MapTexts } from "../Map/SkyRenderer.ts";
import { compassKeys } from "../Utilities/Angles.ts";

/** The kind of any object, for its icon and type text. */
type ObjectKind = SolarSystemKind | DeepSkyGroup | "star" | "constellation";

/** Gets the kind of a resolved object. */
const objectKind = (object: ResolvedObject): ObjectKind => {
    switch (object.ref.type) {
        case "solar":
            return "solar" in object ? object.solar.kind : "planet";
        case "star":
            return "star";
        case "dso":
            return "dso" in object ? deepSkyGroup(object.dso.type) : "galaxy";
        case "constellation":
            return "constellation";
    }
};

/** The names of the sky objects in the UI language. */
const useSkyNames = () => {
    const { t, i18n } = useTranslation();
    const language = i18n.language === "fi" ? "fi" : "en";

    return React.useMemo(() => {
        const solarSystemName = (id: SolarSystemId) => t(`bodies.${id}`);
        const constellationName = (id: string) => {
            const c = constellationsById.get(id);
            return c ? c[language] || c.la : id;
        };
        const deepSkyName = (id: string) => {
            const d = deepSkyById.get(id);
            return d ? d[language] || d.en : "";
        };
        /** The main name of an object, e.g. "Sirius", "M31 Andromeda Galaxy" or "Orion". */
        const objectName = (object: ResolvedObject) => {
            switch (object.ref.type) {
                case "solar":
                    return solarSystemName(object.ref.id);
                case "star": {
                    const star = "star" in object ? object.star : null;
                    return star?.name ?? star?.designation ?? `HIP ${object.ref.hip}`;
                }
                case "dso": {
                    const name = deepSkyName(object.ref.id);
                    return name ? `${object.ref.id} ${name}` : object.ref.id;
                }
                case "constellation":
                    return constellationName(object.ref.id);
            }
        };
        const mapTexts: MapTexts = {
            cardinals: compassKeys.map(k => t(`cardinals.${k}`)),
            solarSystemName,
            constellationName,
            deepSkyName,
        };
        return { solarSystemName, constellationName, deepSkyName, objectName, mapTexts, language };
    }, [t, language]);
};

export type { ObjectKind };
export { objectKind, useSkyNames };
