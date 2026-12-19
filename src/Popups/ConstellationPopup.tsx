import { faCrosshairs, faRotateLeft } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Button, Empty, Input, Modal, Select, Slider, Switch, Tag, Tooltip, Typography } from "antd";
import classNames from "classnames";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import { ConstellationFigure, type ConstellationFigureOptions } from "../Components/ConstellationFigure.tsx";
import { readStored, useSettings, writeStored } from "../Context/SettingsContext.tsx";
import { constellationsById, type Star } from "../Data/Catalog.ts";
import {
    type ConstellationSetGroup,
    type ConstellationSetId,
    constellationFamily,
    constellationSets,
    constellationSetsById,
    isConstellationSetId,
} from "../Data/ConstellationSets.ts";
import { useSkyNames } from "../Hooks/UseSkyNames.ts";
import { getConstellationShape, getConstellationStars } from "../Map/ConstellationGeometry.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";
import { formatNumber } from "../Utilities/Format.ts";

/** The props for the {@link ConstellationPopup} component. */
type ConstellationPopupProps = {
    /** A value indicating whether this popup is visible. */
    visible: boolean;
    /** The constellation to show when the popup opens; the last one shown when not given. */
    constellationId?: string | null;
    darkMode: boolean;
    /** Occurs when the popup has been closed. */
    onClose: () => void;
    /** Occurs when the user wants to see the constellation on the sky map. */
    onShowOnMap: (id: string) => void;
} & BaseProps;

/** The remembered state of the view. */
type StoredState = { id: string; set: ConstellationSetId; options: ConstellationFigureOptions };

const storageKey = "constellationView";

const defaultState: StoredState = {
    id: "Ori",
    set: "all",
    options: { rotation: 0, mirror: false, starNames: true, boundaries: true, fieldStars: true },
};

const isStoredState = (value: unknown): value is StoredState => {
    const v = value as StoredState | null;
    return (
        typeof v === "object" &&
        v !== null &&
        constellationsById.has(v.id) &&
        isConstellationSetId(v.set) &&
        typeof v.options === "object" &&
        typeof v.options?.rotation === "number" &&
        typeof v.options.mirror === "boolean" &&
        typeof v.options.starNames === "boolean" &&
        typeof v.options.boundaries === "boolean" &&
        typeof v.options.fieldStars === "boolean"
    );
};

const setGroups: ConstellationSetGroup[] = ["general", "history", "families"];

/** The Latin name; the catalog names Serpens by its parts (Serpens Caput and Serpens Cauda). */
const latinName = (id: string) => (id === "Ser" ? "Serpens" : (constellationsById.get(id)?.la ?? id));

/**
 * The constellation view: one constellation drawn on its own, picked from a set of constellations (the
 * hemispheres, the ones rising at the place, Ptolemy's or one of the families), with its facts and stars.
 */
let ConstellationPopup = ({
    className,
    visible,
    constellationId,
    darkMode,
    onClose,
    onShowOnMap,
}: ConstellationPopupProps) => {
    const { t, i18n } = useTranslation();
    const locale = i18n.language;
    const { place } = useSettings();
    const names = useSkyNames();

    const [state, setState] = React.useState<StoredState>(() => readStored(storageKey, isStoredState, defaultState));
    const { id, set, options } = state;
    React.useEffect(() => writeStored(storageKey, state), [state]);

    const [filter, setFilter] = React.useState("");
    const [hovered, setHovered] = React.useState<Star | null>(null);
    const listRef = React.useRef<HTMLDivElement>(null);

    // Opening for a given constellation shows it in a set that has it.
    React.useEffect(() => {
        if (visible && constellationId && constellationsById.has(constellationId)) {
            setState(s => {
                const inSet = constellationSetsById.get(s.set)?.ids(place.latitude).includes(constellationId);
                return { ...s, id: constellationId, set: inSet ? s.set : "all" };
            });
            setFilter("");
        }
    }, [visible, constellationId, place.latitude]);

    // The constellations of the set, by their Latin name, narrowed by the filter text.
    const setIds = React.useMemo(
        () => constellationSetsById.get(set)?.ids(place.latitude) ?? [],
        [set, place.latitude]
    );
    const listed = React.useMemo(() => {
        const text = filter.trim().toLocaleLowerCase(locale);
        return setIds
            .map(c => constellationsById.get(c))
            .filter(c => c !== undefined)
            .filter(
                c =>
                    !text ||
                    [c.id, latinName(c.id), names.constellationName(c.id)].some(s =>
                        s.toLocaleLowerCase(locale).includes(text)
                    )
            )
            .sort((a, b) => latinName(a.id).localeCompare(latinName(b.id), locale));
    }, [setIds, filter, locale, names]);

    const select = React.useCallback((next: string) => {
        setState(s => ({ ...s, id: next }));
        setHovered(null);
    }, []);

    const changeSet = (next: ConstellationSetId) => {
        const ids = constellationSetsById.get(next)?.ids(place.latitude) ?? [];
        setState(s => {
            if (ids.includes(s.id)) {
                return { ...s, set: next };
            }
            const first = [...ids].sort((a, b) => latinName(a).localeCompare(latinName(b), locale))[0];
            return { ...s, set: next, id: first ?? s.id };
        });
        setFilter("");
        setHovered(null);
    };

    const changeOptions = (update: Partial<ConstellationFigureOptions>) =>
        setState(s => ({ ...s, options: { ...s.options, ...update } }));

    // Up and down move through the list.
    const onListKeyDown = (e: React.KeyboardEvent) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") {
            return;
        }
        e.preventDefault();
        const index = listed.findIndex(c => c.id === id);
        const next = listed[Math.max(0, Math.min(listed.length - 1, index + (e.key === "ArrowDown" ? 1 : -1)))];
        if (next) {
            select(next.id);
            listRef.current?.querySelector<HTMLButtonElement>(`[data-id="${next.id}"]`)?.focus();
        }
    };

    // Keeps the selected constellation in sight in the list.
    React.useEffect(() => {
        if (visible) {
            listRef.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
        }
    }, [visible, id]);

    const constellation = constellationsById.get(id);
    const shape = getConstellationShape(id);
    const stars = React.useMemo(() => getConstellationStars(id), [id]);
    const family = constellationFamily(id);
    const memberOf = constellationSets.filter(
        s => s.group !== "general" && s.id !== family && s.ids(place.latitude).includes(id)
    );
    const commonName = names.constellationName(id);
    const latin = latinName(id);
    const starName = (star: Star) => [star.name, star.designation].filter(Boolean).join(" · ") || `HIP ${star.hip}`;

    return (
        <Modal
            title={t("constellations.title")}
            open={visible}
            onCancel={onClose}
            footer={null}
            width="min(1180px, calc(100vw - 24px))"
            centered
            // Above the side panels, which stay open beside it.
            zIndex={1100}
        >
            <div className={classNames(ConstellationPopup.name, className)}>
                <aside className="ConstellationPopup-list-pane">
                    <Select<ConstellationSetId>
                        aria-label={t("constellations.set")}
                        value={set}
                        onChange={changeSet}
                        options={setGroups.map(group => ({
                            label: t(`constellations.setGroups.${group}`),
                            options: constellationSets
                                .filter(s => s.group === group)
                                .map(s => ({
                                    value: s.id,
                                    label: `${t(`constellations.sets.${s.id}`, { place: place.name })} (${s.ids(place.latitude).length})`,
                                })),
                        }))}
                        popupMatchSelectWidth={false}
                    />
                    <Typography.Text type="secondary" className="ConstellationPopup-set-hint">
                        {t(`constellations.setHints.${set}`, { place: place.name })}
                    </Typography.Text>
                    <Input.Search
                        allowClear
                        value={filter}
                        onChange={e => setFilter(e.target.value)}
                        placeholder={t("constellations.filter")}
                        aria-label={t("constellations.filter")}
                    />
                    <div
                        className="ConstellationPopup-list"
                        ref={listRef}
                        role="listbox"
                        aria-label={t("constellations.list")}
                        tabIndex={-1}
                        onKeyDown={onListKeyDown}
                    >
                        {listed.length === 0 && (
                            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("constellations.noMatch")}>
                                {set !== "all" && (
                                    <Button size="small" onClick={() => setState(s => ({ ...s, set: "all" }))}>
                                        {t("constellations.searchAll")}
                                    </Button>
                                )}
                            </Empty>
                        )}
                        {listed.map(c => {
                            const common = names.constellationName(c.id);
                            return (
                                <button
                                    type="button"
                                    role="option"
                                    aria-selected={c.id === id}
                                    key={c.id}
                                    data-id={c.id}
                                    tabIndex={c.id === id ? 0 : -1}
                                    className={classNames("ConstellationPopup-item", { selected: c.id === id })}
                                    onClick={() => select(c.id)}
                                >
                                    <span className="abbr">{c.id}</span>
                                    <span className="names">
                                        <span className="latin">{latinName(c.id)}</span>
                                        {common !== latinName(c.id) && <span className="common">{common}</span>}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                    <Typography.Text type="secondary" className="ConstellationPopup-count">
                        {t("constellations.count", { count: listed.length })}
                    </Typography.Text>
                </aside>

                <section className="ConstellationPopup-figure-pane">
                    <header className="ConstellationPopup-header">
                        <div>
                            <Typography.Title level={3}>{latin}</Typography.Title>
                            <Typography.Text type="secondary">
                                {[commonName !== latin ? commonName : null, id, constellation?.gen]
                                    .filter(Boolean)
                                    .join(" · ")}
                            </Typography.Text>
                        </div>
                        <Button icon={<FontAwesomeIcon icon={faCrosshairs} />} onClick={() => onShowOnMap(id)}>
                            {t("constellations.showOnMap")}
                        </Button>
                    </header>

                    <div className="ConstellationPopup-figure">
                        <ConstellationFigure
                            id={id}
                            options={options}
                            darkMode={darkMode}
                            highlight={hovered?.hip ?? null}
                            onHoverStar={setHovered}
                            label={t("constellations.figureLabel", { name: latin })}
                        />
                        <div className="ConstellationPopup-hover" aria-live="polite">
                            {hovered
                                ? `${starName(hovered)} · ${t("constellations.magnitude", {
                                      value: formatNumber(hovered.mag, locale, 2),
                                  })}`
                                : t("constellations.hoverHint")}
                        </div>
                    </div>

                    <div className="ConstellationPopup-controls">
                        <div className="ConstellationPopup-rotation">
                            <span>{t("constellations.rotation")}</span>
                            <Slider
                                min={-180}
                                max={180}
                                value={options.rotation}
                                onChange={value => changeOptions({ rotation: value })}
                                tooltip={{ formatter: value => `${value}°` }}
                                aria-label={t("constellations.rotation")}
                            />
                            <Tooltip title={t("constellations.resetRotation")}>
                                <Button
                                    type="text"
                                    icon={<FontAwesomeIcon icon={faRotateLeft} />}
                                    aria-label={t("constellations.resetRotation")}
                                    disabled={options.rotation === 0}
                                    onClick={() => changeOptions({ rotation: 0 })}
                                />
                            </Tooltip>
                        </div>
                        <div className="ConstellationPopup-switches">
                            {(["starNames", "boundaries", "fieldStars", "mirror"] as const).map(key => (
                                <label key={key}>
                                    <Switch
                                        size="small"
                                        checked={options[key]}
                                        onChange={checked => changeOptions({ [key]: checked })}
                                    />
                                    <span>{t(`constellations.${key}`)}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                </section>

                <aside className="ConstellationPopup-facts">
                    <dl>
                        {family && (
                            <>
                                <dt>{t("constellations.family")}</dt>
                                <dd>
                                    <Button type="link" size="small" onClick={() => changeSet(family)}>
                                        {t(`constellations.sets.${family}`)}
                                    </Button>
                                </dd>
                            </>
                        )}
                        {memberOf.length > 0 && (
                            <>
                                <dt>{t("constellations.alsoIn")}</dt>
                                <dd>
                                    {memberOf.map(s => (
                                        <Tag
                                            key={s.id}
                                            className="ConstellationPopup-tag"
                                            onClick={() => changeSet(s.id)}
                                        >
                                            {t(`constellations.sets.${s.id}`, { place: place.name })}
                                        </Tag>
                                    ))}
                                </dd>
                            </>
                        )}
                        {shape && (
                            <>
                                <dt>{t("constellations.area")}</dt>
                                <dd>{t("constellations.areaValue", { value: formatNumber(shape.area, locale) })}</dd>
                                <dt>{t("constellations.declinations")}</dt>
                                <dd>
                                    {formatNumber(shape.declinations[0], locale)}° …{" "}
                                    {formatNumber(shape.declinations[1], locale)}°
                                </dd>
                            </>
                        )}
                        <dt>{t("constellations.stars")}</dt>
                        <dd>{formatNumber(stars.length, locale)}</dd>
                    </dl>
                    {stars.length > 0 && (
                        <>
                            <Typography.Text strong>{t("constellations.brightest")}</Typography.Text>
                            <ol className="ConstellationPopup-brightest">
                                {stars.slice(0, 8).map(s => (
                                    <li key={s.hip}>
                                        <button
                                            type="button"
                                            className={classNames({ active: hovered?.hip === s.hip })}
                                            onPointerEnter={() => setHovered(s)}
                                            onFocus={() => setHovered(s)}
                                            onClick={() => setHovered(s)}
                                        >
                                            <span>{starName(s)}</span>
                                            <span className="mag">{formatNumber(s.mag, locale, 2)}</span>
                                        </button>
                                    </li>
                                ))}
                            </ol>
                        </>
                    )}
                </aside>
            </div>
        </Modal>
    );
};

ConstellationPopup = styled(ConstellationPopup)`
    display: grid;
    grid-template-columns: 250px minmax(0, 1fr) 240px;
    grid-template-areas: "list figure facts";
    gap: 20px;
    margin-top: 12px;
    height: min(720px, calc(100dvh - 140px));

    .ConstellationPopup-list-pane {
        grid-area: list;
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 0;
    }
    .ConstellationPopup-set-hint,
    .ConstellationPopup-count {
        font-size: 12px;
    }
    .ConstellationPopup-list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding-right: 4px;
    }
    .ConstellationPopup-item {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 6px 8px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
        &:hover {
            background: var(--ant-color-fill-tertiary, rgba(128, 128, 128, 0.12));
        }
        &.selected {
            background: var(--ant-color-primary-bg, rgba(22, 119, 255, 0.15));
            color: var(--ant-color-primary, inherit);
        }
        &:focus-visible {
            outline: 2px solid var(--ant-color-primary, #1677ff);
            outline-offset: -2px;
        }
        .abbr {
            flex: 0 0 34px;
            font-family: ui-monospace, monospace;
            font-size: 12px;
            opacity: 0.7;
        }
        .names {
            display: flex;
            flex-direction: column;
            min-width: 0;
            line-height: 1.25;
        }
        .latin {
            font-weight: 600;
        }
        .common {
            font-size: 12px;
            opacity: 0.7;
        }
    }

    .ConstellationPopup-figure-pane {
        grid-area: figure;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-height: 0;
    }
    .ConstellationPopup-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        h3 {
            margin: 0;
        }
    }
    .ConstellationPopup-figure {
        position: relative;
        flex: 1;
        min-height: 240px;
        display: flex;
        justify-content: center;
        svg {
            aspect-ratio: 1;
            width: auto;
            max-width: 100%;
            height: 100%;
        }
    }
    .ConstellationPopup-hover {
        position: absolute;
        left: 50%;
        bottom: 10px;
        transform: translateX(-50%);
        max-width: calc(100% - 20px);
        padding: 3px 12px;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.55);
        color: #fff;
        font-size: 12px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        pointer-events: none;
    }
    .ConstellationPopup-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 20px;
    }
    .ConstellationPopup-rotation {
        flex: 1 1 240px;
        display: flex;
        align-items: center;
        gap: 10px;
        .ant-slider {
            flex: 1;
        }
    }
    .ConstellationPopup-switches {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 16px;
        label {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            cursor: pointer;
        }
    }

    .ConstellationPopup-facts {
        grid-area: facts;
        overflow-y: auto;
        dl {
            display: grid;
            gap: 2px;
            margin: 0 0 16px;
        }
        dt {
            font-size: 12px;
            opacity: 0.65;
            margin-top: 8px;
        }
        dd {
            margin: 0;
            .ant-btn-link {
                padding: 0;
                height: auto;
            }
        }
    }
    .ConstellationPopup-tag {
        cursor: pointer;
        margin: 2px 4px 2px 0;
    }
    .ConstellationPopup-brightest {
        list-style: none;
        margin: 6px 0 0;
        padding: 0;
        button {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            width: 100%;
            padding: 4px 6px;
            border: 0;
            border-radius: 6px;
            background: transparent;
            color: inherit;
            font: inherit;
            text-align: left;
            cursor: pointer;
            &:hover,
            &.active {
                background: var(--ant-color-fill-tertiary, rgba(128, 128, 128, 0.12));
            }
        }
        .mag {
            font-variant-numeric: tabular-nums;
            opacity: 0.7;
        }
    }

    @media (max-width: 1000px) {
        grid-template-columns: 220px minmax(0, 1fr);
        grid-template-areas:
            "list figure"
            "list facts";
        grid-template-rows: minmax(0, 1fr) auto;
        .ConstellationPopup-facts {
            max-height: 180px;
        }
    }
    @media (max-width: 720px) {
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas: "figure" "list" "facts";
        grid-template-rows: auto auto auto;
        height: auto;
        .ConstellationPopup-figure {
            flex: none;
            svg {
                width: 100%;
                height: auto;
            }
        }
        .ConstellationPopup-list {
            max-height: 220px;
        }
        .ConstellationPopup-facts {
            max-height: none;
        }
    }
`;

export { ConstellationPopup };
