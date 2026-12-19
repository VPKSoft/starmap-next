import { faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { AutoComplete, Input } from "antd";
import classNames from "classnames";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import { solarSystemIds, solarSystemKind } from "../Astronomy/Sky.ts";
import { constellationCatalog, deepSkyCatalog, deepSkyGroup, starCatalog } from "../Data/Catalog.ts";
import { type ObjectKind, useSkyNames } from "../Hooks/UseSkyNames.ts";
import { objectKey, parseObjectKey, type SkyObjectRef } from "../Map/SkyObjects.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";
import { ObjectIcon } from "./ObjectIcon.tsx";

/** The props for the {@link ObjectSearch} component. */
type ObjectSearchProps = {
    onPick: (ref: SkyObjectRef) => void;
} & BaseProps;

type Entry = {
    ref: SkyObjectRef;
    kind: ObjectKind;
    name: string;
    detail: string;
    /** The texts the search matches, normalized. */
    keys: string[];
    /** The ordering of equally good matches: brighter or more important first. */
    rank: number;
    bv?: number;
};

/** Lowercases and removes the accents, so "Bootes" finds "Boötes". */
const normalize = (text: string) =>
    text
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .trim();

/** Finds the solar system objects, the named stars, the constellations and the deep-sky objects by name. */
let ObjectSearch = ({ className, onPick }: ObjectSearchProps) => {
    const { t } = useTranslation();
    const { solarSystemName, constellationName, deepSkyName } = useSkyNames();
    const [query, setQuery] = React.useState("");

    const entries = React.useMemo(() => {
        const list: Entry[] = [];
        for (const [i, id] of solarSystemIds.entries()) {
            const kind = solarSystemKind(id);
            list.push({
                ref: { type: "solar", id },
                kind,
                name: solarSystemName(id),
                detail: t(`kinds.${kind}`),
                keys: [normalize(solarSystemName(id)), id],
                rank: i,
            });
        }
        for (const c of constellationCatalog) {
            list.push({
                ref: { type: "constellation", id: c.id },
                kind: "constellation",
                name: constellationName(c.id),
                detail: `${t("kinds.constellation")} · ${c.la}`,
                keys: [normalize(constellationName(c.id)), normalize(c.la), normalize(c.en), c.id.toLowerCase()],
                rank: 100 + c.rank,
            });
        }
        for (const s of starCatalog) {
            if (!s.name && !(s.designation && s.mag < 4.5)) {
                continue;
            }
            const name = s.name ?? s.designation ?? "";
            list.push({
                ref: { type: "star", hip: s.hip },
                kind: "star",
                name,
                detail: [t("kinds.star"), s.name ? s.designation : undefined, `${s.mag.toFixed(1)} mag`]
                    .filter(Boolean)
                    .join(" · "),
                keys: [normalize(name), ...(s.designation ? [normalize(s.designation)] : []), `hip ${s.hip}`],
                rank: 200 + s.mag,
                bv: s.bv,
            });
        }
        for (const d of deepSkyCatalog) {
            const name = deepSkyName(d.id);
            const kind = deepSkyGroup(d.type);
            list.push({
                ref: { type: "dso", id: d.id },
                kind,
                name: name ? `${d.id} ${name}` : d.id,
                detail: [t(`kinds.${kind}`), d.desig !== d.id ? d.desig : undefined].filter(Boolean).join(" · "),
                keys: [normalize(d.id), normalize(d.desig), ...(name ? [normalize(name)] : []), normalize(d.en)],
                rank: 300 + (d.mag ?? 15),
            });
        }
        return list;
    }, [t, solarSystemName, constellationName, deepSkyName]);

    const results = React.useMemo(() => {
        const q = normalize(query);
        if (q.length === 0) {
            return [];
        }
        const scored: { entry: Entry; score: number }[] = [];
        for (const entry of entries) {
            let score = Number.POSITIVE_INFINITY;
            for (const key of entry.keys) {
                if (key === q) {
                    score = Math.min(score, 0);
                } else if (key.startsWith(q)) {
                    score = Math.min(score, 1);
                } else if (q.length >= 2 && key.includes(q)) {
                    score = Math.min(score, 2);
                }
            }
            if (Number.isFinite(score)) {
                scored.push({ entry, score });
            }
        }
        scored.sort((a, b) => a.score - b.score || a.entry.rank - b.entry.rank);
        return scored.slice(0, 12).map(s => s.entry);
    }, [entries, query]);

    const pick = (value: string) => {
        const ref = parseObjectKey(value);
        if (ref) {
            onPick(ref);
        }
        setQuery("");
    };

    return (
        <AutoComplete
            className={classNames(ObjectSearch.name, className)}
            value={query}
            onSearch={setQuery}
            onChange={setQuery}
            onSelect={pick}
            popupMatchSelectWidth={320}
            options={results.map(r => ({
                value: objectKey(r.ref),
                label: (
                    <div className="ObjectSearch-option">
                        <ObjectIcon
                            kind={r.kind}
                            solarId={r.ref.type === "solar" ? r.ref.id : undefined}
                            bv={r.bv}
                            size={22}
                        />
                        <div className="ObjectSearch-text">
                            <strong>{r.name}</strong>
                            <span>{r.detail}</span>
                        </div>
                    </div>
                ),
            }))}
            notFoundContent={query.trim().length > 0 ? t("search.noResults") : undefined}
        >
            <Input
                aria-label={t("search.label")}
                placeholder={t("search.placeholder")}
                prefix={<FontAwesomeIcon icon={faMagnifyingGlass} />}
                allowClear
            />
        </AutoComplete>
    );
};

ObjectSearch = styled(ObjectSearch)`
    width: 280px;
    max-width: 100%;
`;

export { ObjectSearch };
