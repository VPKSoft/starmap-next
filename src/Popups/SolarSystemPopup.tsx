import {
    faBackward,
    faClock,
    faCrosshairs,
    faExpand,
    faForward,
    faPause,
    faRotateLeft,
    faStepBackward,
    faStepForward,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Button, DatePicker, Modal, Segmented, Select, Slider, Space, Switch, Tooltip, Typography } from "antd";
import classNames from "classnames";
import dayjs, { type Dayjs } from "dayjs";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import {
    getOrreryFacts,
    getOrreryPositions,
    isOrreryBodyId,
    type OrreryBodyId,
    type OrreryGroup,
    orreryGroup,
    orreryGroups,
} from "../Astronomy/Orrery.ts";
import type { SolarSystemId } from "../Astronomy/Sky.ts";
import { getZonedParts, zonedTimeToInstant } from "../Astronomy/Zoned.ts";
import { ObjectIcon } from "../Components/ObjectIcon.tsx";
import {
    SolarSystemDiagram,
    type SolarSystemViewOptions,
    solarSystemLimits,
} from "../Components/SolarSystemDiagram.tsx";
import { readStored, useSettings, writeStored } from "../Context/SettingsContext.tsx";
import type { BaseProps } from "../Types/BaseTypes.ts";
import { formatDateTime, formatNumber } from "../Utilities/Format.ts";

/** The props for the {@link SolarSystemPopup} component. */
type SolarSystemPopupProps = {
    /** A value indicating whether this popup is visible. */
    visible: boolean;
    /** The body to show when the popup opens; the last one shown when not given. */
    bodyId?: OrreryBodyId | null;
    /** The time of the sky map; the view starts from it when it opens. */
    time: Date;
    /** Occurs when the popup has been closed. */
    onClose: () => void;
    /** Occurs when the user wants to see the body on the sky map. */
    onShowOnMap: (id: SolarSystemId) => void;
} & BaseProps;

/** The time units of the steps and of the running time (one unit per second). */
const timeUnits = [
    { key: "day", days: 1 },
    { key: "week", days: 7 },
    { key: "month", days: 30.436875 },
    { key: "year", days: 365.25 },
] as const;

type TimeUnit = (typeof timeUnits)[number]["key"];

/** The zoom presets: the distance to the edge of the view (AU). */
const zoomPresets = [
    { key: "inner", extent: 1.8 },
    { key: "jupiter", extent: 6 },
    { key: "planets", extent: 32 },
    { key: "kuiper", extent: 100 },
    { key: "sedna", extent: 1000 },
] as const;

/** The remembered state of the view. */
type StoredState = { options: SolarSystemViewOptions; selected: OrreryBodyId; unit: TimeUnit };

const storageKey = "solarSystemView";

const defaultOptions: SolarSystemViewOptions = {
    tilt: 30,
    rotation: 0,
    extent: 32,
    scale: "linear",
    center: "sun",
    orbits: true,
    labels: true,
    dwarfPlanets: true,
    minorBodies: false,
};

const defaultState: StoredState = { options: defaultOptions, selected: "earth", unit: "week" };

const isStoredState = (value: unknown): value is StoredState => {
    const v = value as StoredState | null;
    const o = v?.options;
    return (
        typeof v === "object" &&
        v !== null &&
        isOrreryBodyId(v.selected) &&
        timeUnits.some(u => u.key === v.unit) &&
        typeof o === "object" &&
        o !== null &&
        typeof o.tilt === "number" &&
        typeof o.rotation === "number" &&
        typeof o.extent === "number" &&
        (o.scale === "linear" || o.scale === "compressed") &&
        (o.center === "sun" || o.center === "earth") &&
        typeof o.orbits === "boolean" &&
        typeof o.labels === "boolean" &&
        typeof o.dwarfPlanets === "boolean" &&
        typeof o.minorBodies === "boolean"
    );
};

/** The option that shows the group of a body. */
const groupOption: Record<OrreryGroup, keyof SolarSystemViewOptions | null> = {
    planets: null,
    dwarfPlanets: "dwarfPlanets",
    minorBodies: "minorBodies",
};

const kmPerAu = 149597870.7;

/** The light seconds of an astronomical unit. */
const lightSecondsPerAu = 499.004784;

const superscripts = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** Formats a large number as `5.972 × 10²⁴`. */
const formatScientific = (value: number, locale: string) => {
    const exponent = Math.floor(Math.log10(Math.abs(value)));
    const mantissa = value / 10 ** exponent;
    const power = String(exponent)
        .split("")
        .map(c => (c === "-" ? "⁻" : superscripts[Number(c)]))
        .join("");
    return `${formatNumber(mantissa, locale, 3)} × 10${power}`;
};

/** The count of decimals for a distance in AU. */
const auDecimals = (au: number) => (au < 10 ? 3 : au < 100 ? 2 : 1);

/**
 * The solar system view: the Sun, the planets, the dwarf planets and optionally the large asteroids on their
 * orbits, seen from outside at any time, with the facts of the picked body.
 */
let SolarSystemPopup = ({ className, visible, bodyId, time: skyTime, onClose, onShowOnMap }: SolarSystemPopupProps) => {
    const { t, i18n } = useTranslation();
    const locale = i18n.language;
    const { place, hourCycle } = useSettings();

    const [state, setState] = React.useState<StoredState>(() => readStored(storageKey, isStoredState, defaultState));
    const { options, selected, unit } = state;
    React.useEffect(() => {
        const timer = window.setTimeout(() => writeStored(storageKey, state), 300);
        return () => window.clearTimeout(timer);
    }, [state]);

    const changeOptions = React.useCallback(
        (update: Partial<SolarSystemViewOptions>) => setState(s => ({ ...s, options: { ...s.options, ...update } })),
        []
    );

    /** Picks a body and shows its group if it is hidden. */
    const select = React.useCallback((id: OrreryBodyId) => {
        setState(s => {
            const group = orreryGroup(id);
            const option = group ? groupOption[group] : null;
            return {
                ...s,
                selected: id,
                options: option && !s.options[option] ? { ...s.options, [option]: true } : s.options,
            };
        });
    }, []);

    // The time: from the sky map when the popup opens, then stepped or run here.
    const [time, setTime] = React.useState(skyTime);
    const [running, setRunning] = React.useState<-1 | 0 | 1>(0);
    const skyTimeRef = React.useRef(skyTime);
    skyTimeRef.current = skyTime;

    React.useEffect(() => {
        if (visible) {
            setTime(skyTimeRef.current);
            setRunning(0);
        }
    }, [visible]);

    React.useEffect(() => {
        if (visible && bodyId) {
            select(bodyId);
        }
    }, [visible, bodyId, select]);

    const unitDays = timeUnits.find(u => u.key === unit)?.days ?? 7;

    React.useEffect(() => {
        if (!visible || running === 0) {
            return;
        }
        let handle = 0;
        let last = performance.now();
        const tick = (now: number) => {
            const dt = Math.min(100, now - last);
            last = now;
            setTime(previous => new Date(previous.getTime() + running * unitDays * 86400 * dt));
            handle = requestAnimationFrame(tick);
        };
        handle = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(handle);
    }, [visible, running, unitDays]);

    const stepTime = (direction: -1 | 1) => {
        setRunning(0);
        setTime(previous => new Date(previous.getTime() + direction * unitDays * 86400000));
    };

    // The picker shows the date at the place.
    const parts = getZonedParts(time, place.timeZone);
    const pickerValue = dayjs(new Date(parts.year, parts.month - 1, parts.day));
    const pickDate = (picked: Dayjs | null) => {
        if (picked) {
            setRunning(0);
            setTime(
                zonedTimeToInstant(
                    { year: picked.year(), month: picked.month() + 1, day: picked.date() },
                    place.timeZone,
                    parts.hour,
                    parts.minute
                )
            );
        }
    };

    const [hovered, setHovered] = React.useState<OrreryBodyId | null>(null);
    const nameOf = React.useCallback((id: OrreryBodyId) => t(`bodies.${id}`), [t]);
    const scaleText = React.useCallback(
        (au: number) => t("solarSystem.au", { value: formatNumber(au, locale, au < 1 ? 1 : 0) }),
        [t, locale]
    );

    const positions = React.useMemo(() => getOrreryPositions(time), [time]);
    const facts = getOrreryFacts(selected, positions);
    const hoveredFacts = hovered ? getOrreryFacts(hovered, positions) : null;

    const au = (value: number) => t("solarSystem.au", { value: formatNumber(value, locale, auDecimals(value)) });
    const millionKm = (value: number) =>
        t("solarSystem.millionKm", { value: formatNumber((value * kmPerAu) / 1e6, locale, value < 1 ? 2 : 1) });
    const lightTime = (distance: number) => {
        const minutes = (distance * lightSecondsPerAu) / 60;
        return minutes < 120
            ? t("solarSystem.lightMinutes", { value: formatNumber(minutes, locale, 1) })
            : t("solarSystem.lightHours", { value: formatNumber(minutes / 60, locale, 1) });
    };

    const rows: { label: string; value: React.ReactNode }[] = [];
    if (facts.orbit) {
        rows.push({
            label: t("solarSystem.sunDistance"),
            value: (
                <>
                    {au(facts.sunDistance)}
                    <small>{millionKm(facts.sunDistance)}</small>
                </>
            ),
        });
    }
    if (selected !== "earth") {
        rows.push({
            label: t("solarSystem.earthDistance"),
            value: (
                <>
                    {au(facts.earthDistance)}
                    <small>
                        {millionKm(facts.earthDistance)} · {lightTime(facts.earthDistance)}
                    </small>
                </>
            ),
        });
    }
    if (facts.speed !== undefined) {
        rows.push({
            label: t("solarSystem.speed"),
            value: t("solarSystem.kmPerSecond", { value: formatNumber(facts.speed, locale, 1) }),
        });
    }
    if (facts.longitude !== undefined && facts.latitude !== undefined) {
        rows.push({
            label: t("solarSystem.eclipticPosition"),
            value: t("solarSystem.longitudeLatitude", {
                longitude: formatNumber(facts.longitude, locale, 1),
                latitude: formatNumber(facts.latitude, locale, 1),
            }),
        });
    }
    if (facts.orbit) {
        const o = facts.orbit;
        rows.push({ label: t("solarSystem.semiMajorAxis"), value: au(o.a) });
        rows.push({ label: t("solarSystem.perihelionAphelion"), value: `${au(o.perihelion)} … ${au(o.aphelion)}` });
        rows.push({ label: t("solarSystem.eccentricity"), value: formatNumber(o.e, locale, 3) });
        rows.push({ label: t("solarSystem.inclination"), value: `${formatNumber(o.i, locale, 2)}°` });
        rows.push({
            label: t("solarSystem.period"),
            value:
                o.period < 2
                    ? t("solarSystem.days", { value: formatNumber(o.period * 365.25, locale, 1) })
                    : t("solarSystem.years", { value: formatNumber(o.period, locale, o.period < 100 ? 2 : 0) }),
        });
    }
    rows.push({
        label: t("solarSystem.radius"),
        value: t("details.distanceKm", { value: formatNumber(facts.radius, locale, 0) }),
    });
    if (facts.mass !== undefined) {
        rows.push({
            label: t("solarSystem.mass"),
            value: t("solarSystem.kg", { value: formatScientific(facts.mass, locale) }),
        });
    }
    if (facts.density !== undefined) {
        rows.push({
            label: t("solarSystem.density"),
            value: t("solarSystem.gramsPerCm3", { value: formatNumber(facts.density / 1000, locale, 2) }),
        });
    }
    if (facts.gravity !== undefined) {
        rows.push({
            label: t("solarSystem.gravity"),
            value: t("solarSystem.gravityValue", {
                value: formatNumber(facts.gravity, locale, facts.gravity < 1 ? 2 : 1),
                g: formatNumber(facts.gravity / 9.80665, locale, 2),
            }),
        });
    }
    if (facts.escapeVelocity !== undefined) {
        rows.push({
            label: t("solarSystem.escapeVelocity"),
            value: t("solarSystem.kmPerSecond", { value: formatNumber(facts.escapeVelocity, locale, 1) }),
        });
    }
    if (facts.rotation !== undefined) {
        const hours = Math.abs(facts.rotation);
        const period =
            hours < 48
                ? t("solarSystem.hours", { value: formatNumber(hours, locale, 2) })
                : t("solarSystem.days", { value: formatNumber(hours / 24, locale, 1) });
        rows.push({
            label: t("solarSystem.rotationPeriod"),
            value: facts.rotation < 0 ? t("solarSystem.retrograde", { period }) : period,
        });
    }

    const zoomPreset = zoomPresets.find(p => Math.abs(p.extent - options.extent) / p.extent < 0.01)?.key;
    const bodyName = nameOf(selected);
    const selectGroups: { key: "sun" | OrreryGroup; ids: readonly OrreryBodyId[] }[] = [
        { key: "sun", ids: ["sun"] },
        ...(Object.keys(orreryGroups) as OrreryGroup[]).map(g => ({ key: g, ids: orreryGroups[g] })),
    ];

    return (
        <Modal
            title={t("solarSystem.title")}
            open={visible}
            onCancel={onClose}
            footer={null}
            width="min(1240px, calc(100vw - 24px))"
            centered
            // Above the side panels, which stay open beside it.
            zIndex={1100}
        >
            <div className={classNames(SolarSystemPopup.name, className)}>
                <section className="SolarSystemPopup-main">
                    <div className="SolarSystemPopup-toolbar">
                        <DatePicker
                            aria-label={t("solarSystem.date")}
                            value={pickerValue}
                            onChange={pickDate}
                            allowClear={false}
                            needConfirm={false}
                            format="YYYY-MM-DD"
                        />
                        <Space.Compact>
                            <Tooltip title={t("solarSystem.stepBack")}>
                                <Button
                                    icon={<FontAwesomeIcon icon={faStepBackward} />}
                                    aria-label={t("solarSystem.stepBack")}
                                    onClick={() => stepTime(-1)}
                                />
                            </Tooltip>
                            <Tooltip title={running === -1 ? t("time.pause") : t("solarSystem.runBackward")}>
                                <Button
                                    icon={<FontAwesomeIcon icon={running === -1 ? faPause : faBackward} />}
                                    aria-label={running === -1 ? t("time.pause") : t("solarSystem.runBackward")}
                                    type={running === -1 ? "primary" : "default"}
                                    onClick={() => setRunning(r => (r === -1 ? 0 : -1))}
                                />
                            </Tooltip>
                            <Tooltip title={running === 1 ? t("time.pause") : t("solarSystem.runForward")}>
                                <Button
                                    icon={<FontAwesomeIcon icon={running === 1 ? faPause : faForward} />}
                                    aria-label={running === 1 ? t("time.pause") : t("solarSystem.runForward")}
                                    type={running === 1 ? "primary" : "default"}
                                    onClick={() => setRunning(r => (r === 1 ? 0 : 1))}
                                />
                            </Tooltip>
                            <Tooltip title={t("solarSystem.stepForward")}>
                                <Button
                                    icon={<FontAwesomeIcon icon={faStepForward} />}
                                    aria-label={t("solarSystem.stepForward")}
                                    onClick={() => stepTime(1)}
                                />
                            </Tooltip>
                        </Space.Compact>
                        <Select<TimeUnit>
                            aria-label={t("solarSystem.unit")}
                            value={unit}
                            onChange={value => setState(s => ({ ...s, unit: value }))}
                            options={timeUnits.map(u => ({ value: u.key, label: t(`solarSystem.units.${u.key}`) }))}
                            popupMatchSelectWidth={false}
                        />
                        <Tooltip title={t("solarSystem.now")}>
                            <Button
                                icon={<FontAwesomeIcon icon={faClock} />}
                                onClick={() => {
                                    setRunning(0);
                                    setTime(new Date());
                                }}
                            >
                                {t("time.now")}
                            </Button>
                        </Tooltip>
                        <div className="SolarSystemPopup-spacer" />
                        <Select<string>
                            aria-label={t("solarSystem.zoomTo")}
                            placeholder={t("solarSystem.zoomTo")}
                            value={zoomPreset}
                            onChange={key => {
                                const preset = zoomPresets.find(p => p.key === key);
                                if (preset) {
                                    changeOptions({ extent: preset.extent });
                                }
                            }}
                            options={zoomPresets.map(p => ({ value: p.key, label: t(`solarSystem.zoom.${p.key}`) }))}
                            popupMatchSelectWidth={false}
                            className="SolarSystemPopup-zoom"
                        />
                    </div>

                    <div className="SolarSystemPopup-diagram">
                        <SolarSystemDiagram
                            time={time}
                            options={options}
                            selected={selected}
                            onSelect={select}
                            onHover={setHovered}
                            onOptionsChange={changeOptions}
                            nameOf={nameOf}
                            scaleText={scaleText}
                            label={t("solarSystem.diagramLabel", {
                                time: formatDateTime(time, place.timeZone, locale, hourCycle),
                            })}
                        />
                        <div className="SolarSystemPopup-time">
                            {formatDateTime(time, place.timeZone, locale, hourCycle)}
                        </div>
                        <div className="SolarSystemPopup-hover" aria-live="polite">
                            {hoveredFacts
                                ? `${nameOf(hoveredFacts.id)}${
                                      hoveredFacts.orbit
                                          ? ` · ${t("solarSystem.fromSun", { value: au(hoveredFacts.sunDistance) })}`
                                          : ""
                                  }`
                                : t("solarSystem.hint")}
                        </div>
                    </div>

                    <div className="SolarSystemPopup-controls">
                        <div className="SolarSystemPopup-slider">
                            <span>{t("solarSystem.tilt")}</span>
                            <Slider
                                min={solarSystemLimits.tilt.min}
                                max={solarSystemLimits.tilt.max}
                                value={Math.round(options.tilt)}
                                onChange={value => changeOptions({ tilt: value })}
                                tooltip={{ formatter: value => `${value}°` }}
                                aria-label={t("solarSystem.tilt")}
                            />
                        </div>
                        <div className="SolarSystemPopup-slider">
                            <span>{t("solarSystem.rotation")}</span>
                            <Slider
                                min={0}
                                max={359}
                                value={Math.round(options.rotation) % 360}
                                onChange={value => changeOptions({ rotation: value })}
                                tooltip={{ formatter: value => `${value}°` }}
                                aria-label={t("solarSystem.rotation")}
                            />
                            <Tooltip title={t("solarSystem.resetView")}>
                                <Button
                                    type="text"
                                    icon={<FontAwesomeIcon icon={faRotateLeft} />}
                                    aria-label={t("solarSystem.resetView")}
                                    onClick={() =>
                                        changeOptions({ tilt: defaultOptions.tilt, rotation: defaultOptions.rotation })
                                    }
                                />
                            </Tooltip>
                        </div>
                        <div className="SolarSystemPopup-switches">
                            <Segmented<SolarSystemViewOptions["center"]>
                                size="small"
                                aria-label={t("solarSystem.center")}
                                value={options.center}
                                onChange={value => changeOptions({ center: value })}
                                options={[
                                    { value: "sun", label: t("solarSystem.heliocentric") },
                                    { value: "earth", label: t("solarSystem.geocentric") },
                                ]}
                            />
                            {(["orbits", "labels", "dwarfPlanets", "minorBodies"] as const).map(key => (
                                <label key={key}>
                                    <Switch
                                        size="small"
                                        checked={options[key]}
                                        onChange={checked => changeOptions({ [key]: checked })}
                                    />
                                    <span>{t(`solarSystem.${key}`)}</span>
                                </label>
                            ))}
                            <Tooltip title={t("solarSystem.compressedHint")}>
                                <label>
                                    <Switch
                                        size="small"
                                        checked={options.scale === "compressed"}
                                        onChange={checked =>
                                            changeOptions({ scale: checked ? "compressed" : "linear" })
                                        }
                                    />
                                    <span>{t("solarSystem.compressed")}</span>
                                </label>
                            </Tooltip>
                        </div>
                    </div>
                </section>

                <aside className="SolarSystemPopup-facts">
                    <Select<OrreryBodyId>
                        aria-label={t("solarSystem.body")}
                        value={selected}
                        onChange={select}
                        showSearch={{ optionFilterProp: "title" }}
                        options={selectGroups.map(g => ({
                            label: t(`solarSystem.groups.${g.key}`),
                            options: g.ids.map(id => ({
                                value: id,
                                title: nameOf(id),
                                label: (
                                    <span className="SolarSystemPopup-option">
                                        <ObjectIcon kind="planet" solarId={id} size={16} />
                                        {nameOf(id)}
                                    </span>
                                ),
                            })),
                        }))}
                    />
                    <header className="SolarSystemPopup-header">
                        <ObjectIcon kind={facts.kind} solarId={selected} size={48} />
                        <div>
                            <Typography.Title level={4}>{bodyName}</Typography.Title>
                            <Typography.Text type="secondary">{t(`kinds.${facts.kind}`)}</Typography.Text>
                        </div>
                    </header>
                    <dl>
                        {rows.map(row => (
                            <React.Fragment key={row.label}>
                                <dt>{row.label}</dt>
                                <dd>{row.value}</dd>
                            </React.Fragment>
                        ))}
                    </dl>
                    <div className="SolarSystemPopup-actions">
                        {facts.orbit && (
                            <Button
                                icon={<FontAwesomeIcon icon={faExpand} />}
                                onClick={() =>
                                    changeOptions({
                                        center: "sun",
                                        extent: Math.min(
                                            solarSystemLimits.extent.max,
                                            (facts.orbit?.aphelion ?? 1) * 1.08
                                        ),
                                    })
                                }
                            >
                                {t("solarSystem.fitOrbit")}
                            </Button>
                        )}
                        {selected !== "earth" && (
                            <Button
                                icon={<FontAwesomeIcon icon={faCrosshairs} />}
                                onClick={() => onShowOnMap(selected as SolarSystemId)}
                            >
                                {t("solarSystem.showOnMap")}
                            </Button>
                        )}
                    </div>
                    <Typography.Text type="secondary" className="SolarSystemPopup-note">
                        {t("solarSystem.note")}
                    </Typography.Text>
                </aside>
            </div>
        </Modal>
    );
};

SolarSystemPopup = styled(SolarSystemPopup)`
    display: grid;
    grid-template-columns: minmax(0, 1fr) 290px;
    gap: 20px;
    margin-top: 12px;
    height: min(760px, calc(100dvh - 140px));

    .SolarSystemPopup-main {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-height: 0;
    }
    .SolarSystemPopup-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
    }
    .SolarSystemPopup-spacer {
        flex: 1;
    }
    .SolarSystemPopup-zoom {
        min-width: 150px;
    }
    .SolarSystemPopup-diagram {
        position: relative;
        flex: 1;
        min-height: 260px;
    }
    .SolarSystemPopup-time {
        position: absolute;
        top: 10px;
        left: 12px;
        color: rgba(220, 230, 255, 0.9);
        font-size: 13px;
        font-variant-numeric: tabular-nums;
        pointer-events: none;
    }
    .SolarSystemPopup-hover {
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
    .SolarSystemPopup-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 20px;
    }
    .SolarSystemPopup-slider {
        flex: 1 1 220px;
        display: flex;
        align-items: center;
        gap: 10px;
        .ant-slider {
            flex: 1;
        }
    }
    .SolarSystemPopup-switches {
        flex: 1 1 100%;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 16px;
        label {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            cursor: pointer;
        }
    }

    .SolarSystemPopup-facts {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-height: 0;
        overflow-y: auto;
        padding-right: 4px;
        dl {
            display: grid;
            gap: 2px;
            margin: 0;
        }
        dt {
            font-size: 12px;
            opacity: 0.65;
            margin-top: 6px;
        }
        dd {
            margin: 0;
            font-variant-numeric: tabular-nums;
            small {
                display: block;
                opacity: 0.65;
            }
        }
    }
    .SolarSystemPopup-option {
        display: inline-flex;
        align-items: center;
        gap: 8px;
    }
    .SolarSystemPopup-header {
        display: flex;
        align-items: center;
        gap: 12px;
        h4 {
            margin: 0;
        }
    }
    .SolarSystemPopup-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    .SolarSystemPopup-note {
        font-size: 12px;
    }

    @media (max-width: 900px) {
        grid-template-columns: minmax(0, 1fr);
        height: auto;
        .SolarSystemPopup-diagram {
            flex: none;
            height: min(60vh, 520px);
        }
        .SolarSystemPopup-facts {
            overflow: visible;
        }
    }
`;

export { SolarSystemPopup };
