import { faCrosshairs, faXmark } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { IconChartDots3, IconPlanet } from "@tabler/icons-react";
import { Button, Tag, Tooltip, Typography } from "antd";
import classNames from "classnames";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import { isOrreryBodyId } from "../Astronomy/Orrery.ts";
import {
    getConstellationAt,
    getMoonPhaseAngle,
    getRiseSet,
    majorBodyIds,
    type ObserverPlace,
    type SkyFrame,
    type SolarSystemId,
} from "../Astronomy/Sky.ts";
import { toCalendarDate, toIsoDate, zonedTimeToInstant } from "../Astronomy/Zoned.ts";
import { starCatalog } from "../Data/Catalog.ts";
import { objectKind, useSkyNames } from "../Hooks/UseSkyNames.ts";
import { objectKey, type ResolvedObject, type SkyObjectRef } from "../Map/SkyObjects.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";
import {
    compassKey,
    formatAngle,
    formatArcSeconds,
    formatDeclination,
    formatRightAscension,
} from "../Utilities/Angles.ts";
import { formatDateTime, formatNumber, formatTime, type HourCycle } from "../Utilities/Format.ts";
import { ObjectIcon } from "./ObjectIcon.tsx";

/** The props for the {@link ObjectDetails} component. */
type ObjectDetailsProps = {
    object: ResolvedObject;
    frame: SkyFrame;
    place: ObserverPlace & { timeZone: string };
    hourCycle: HourCycle;
    onCenter: () => void;
    onClose: () => void;
    onSelect: (ref: SkyObjectRef) => void;
    /** Occurs when the user wants to see a constellation in the constellation view. */
    onShowFigure?: (id: string) => void;
    /** Occurs when the user wants to see a body in the solar system view. */
    onShowSolarSystem?: (id: SolarSystemId) => void;
} & BaseProps;

/** The name of a moon phase from the ecliptic longitude difference Moon − Sun (degrees). */
const moonPhaseKey = (angle: number) => {
    const keys = [
        "newMoon",
        "waxingCrescent",
        "firstQuarter",
        "waxingGibbous",
        "fullMoon",
        "waningGibbous",
        "lastQuarter",
        "waningCrescent",
    ] as const;
    return keys[Math.round((((angle % 360) + 360) % 360) / 45) % 8];
};

/** The kilometers of an astronomical unit. */
const kmPerAu = 149597870.7;

/** The details of the selected object: its type, position, brightness, distance and rise and set times. */
let ObjectDetails = ({
    className,
    object,
    frame,
    place,
    hourCycle,
    onCenter,
    onClose,
    onSelect,
    onShowFigure,
    onShowSolarSystem,
}: ObjectDetailsProps) => {
    const { t, i18n } = useTranslation();
    const locale = i18n.language;
    const names = useSkyNames();
    const kind = objectKind(object);
    const objectKeyText = objectKey(object.ref);
    const position = object.position;
    const horizontal = frame.toHorizontal(position);
    const time = frame.time.date;

    // Rise, transit and set during the local day of the shown time; slow to compute, so only when the day changes.
    const day = toCalendarDate(time, place.timeZone);
    const dayKey = toIsoDate(day);
    // biome-ignore lint/correctness/useExhaustiveDependencies: the day is identified by its key.
    const dayStart = React.useMemo(() => zonedTimeToInstant(day, place.timeZone), [dayKey, place.timeZone]);
    const isMajor = object.ref.type === "solar" && (majorBodyIds as readonly string[]).includes(object.ref.id);
    const solarId = object.ref.type === "solar" ? object.ref.id : null;
    const isConstellation = object.ref.type === "constellation";
    // biome-ignore lint/correctness/useExhaustiveDependencies: the position changes slowly; recomputed per object and day.
    const riseSet = React.useMemo(() => {
        if (isConstellation) {
            return null;
        }
        return getRiseSet(isMajor && solarId ? { id: solarId } : { position }, dayStart, place);
    }, [isConstellation, isMajor, solarId, objectKeyText, dayStart, place]);

    const rows: { label: string; value: React.ReactNode }[] = [];
    const constellation = (() => {
        switch (object.ref.type) {
            case "constellation":
                return null;
            case "star":
                return "star" in object ? (object.star.constellation ?? getConstellationAt(position)) : null;
            default:
                return getConstellationAt(position);
        }
    })();

    rows.push({ label: t("details.type"), value: t(`kinds.${kind}`) });
    if (constellation) {
        rows.push({
            label: t("details.constellation"),
            value: (
                <Typography.Link onClick={() => onSelect({ type: "constellation", id: constellation })}>
                    {names.constellationName(constellation)}
                </Typography.Link>
            ),
        });
    }

    if ("solar" in object) {
        const s = object.solar;
        if (s.id !== "sun") {
            rows.push({ label: t("details.magnitude"), value: formatNumber(s.magnitude, locale, 1) });
        }
        rows.push({
            label: t("details.distance"),
            value:
                s.id === "moon"
                    ? t("details.distanceKm", { value: formatNumber(s.distance * kmPerAu, locale, 0) })
                    : t("details.distanceAu", { value: formatNumber(s.distance, locale, s.distance < 10 ? 3 : 2) }),
        });
        if (s.id === "moon") {
            rows.push({
                label: t("details.phase"),
                value: t(`details.moonPhases.${moonPhaseKey(getMoonPhaseAngle(time))}`),
            });
        }
        if (s.id !== "sun") {
            rows.push({
                label: t("details.illumination"),
                value: `${formatNumber(s.illumination * 100, locale, 0)} %`,
            });
            rows.push({ label: t("details.elongation"), value: formatAngle(s.elongation) });
        }
        if (s.diameter) {
            rows.push({ label: t("details.apparentSize"), value: formatArcSeconds(s.diameter) });
        }
    } else if ("star" in object) {
        const s = object.star;
        rows.push({ label: t("details.magnitude"), value: formatNumber(s.mag, locale, 2) });
        rows.push({
            label: t("details.designation"),
            value: [s.name ? s.designation : undefined, `HIP ${s.hip}`].filter(Boolean).join(" · "),
        });
    } else if ("dso" in object) {
        const d = object.dso;
        if (d.mag !== null) {
            rows.push({ label: t("details.magnitude"), value: formatNumber(d.mag, locale, 1) });
        }
        if (d.desig && d.desig !== d.id) {
            rows.push({ label: t("details.designation"), value: d.desig });
        }
        if (d.size !== null && d.size > 0) {
            rows.push({ label: t("details.size"), value: formatArcSeconds(d.size * 60) });
        }
    } else if ("constellation" in object) {
        const c = object.constellation;
        rows.push({ label: t("details.latinName"), value: c.la });
        rows.push({ label: t("details.genitive"), value: c.gen });
        rows.push({ label: t("details.abbreviation"), value: c.id });
    }

    rows.push({ label: t("details.rightAscension"), value: formatRightAscension(position[0]) });
    rows.push({ label: t("details.declination"), value: formatDeclination(position[1]) });
    rows.push({
        label: t("details.azimuth"),
        value: `${formatAngle(horizontal.azimuth)} (${t(`cardinals.${compassKey(horizontal.azimuth)}`)})`,
    });
    rows.push({ label: t("details.altitude"), value: formatAngle(horizontal.altitude, true) });

    const constellationId = object.ref.type === "constellation" ? object.ref.id : null;
    const brightest = constellationId ? starCatalog.filter(s => s.constellation === constellationId).slice(0, 6) : [];

    const formatEvent = (value: Date | null) => formatTime(value, place.timeZone, locale, hourCycle);

    return (
        <div className={classNames(ObjectDetails.name, className)}>
            <div className="ObjectDetails-header">
                <ObjectIcon
                    kind={kind}
                    solarId={object.ref.type === "solar" ? object.ref.id : undefined}
                    bv={"star" in object ? object.star.bv : undefined}
                    size={44}
                />
                <div className="ObjectDetails-title">
                    <Typography.Title level={4}>{names.objectName(object)}</Typography.Title>
                    <Tag color={horizontal.altitude > 0 ? "green" : "default"}>
                        {horizontal.altitude > 0 ? t("details.aboveHorizon") : t("details.belowHorizon")}
                    </Tag>
                </div>
                <Tooltip title={t("details.center")}>
                    <Button
                        icon={<FontAwesomeIcon icon={faCrosshairs} />}
                        aria-label={t("details.center")}
                        onClick={onCenter}
                    />
                </Tooltip>
                <Tooltip title={t("common.close")}>
                    <Button
                        type="text"
                        icon={<FontAwesomeIcon icon={faXmark} />}
                        aria-label={t("common.close")}
                        onClick={onClose}
                    />
                </Tooltip>
            </div>

            <dl className="ObjectDetails-rows">
                {rows.map(row => (
                    <React.Fragment key={row.label}>
                        <dt>{row.label}</dt>
                        <dd>{row.value}</dd>
                    </React.Fragment>
                ))}
            </dl>

            {riseSet && (
                <div className="ObjectDetails-events">
                    {riseSet.alwaysUp || riseSet.alwaysDown ? (
                        <Typography.Text type="secondary">
                            {riseSet.alwaysUp ? t("details.alwaysUp") : t("details.alwaysDown")}
                        </Typography.Text>
                    ) : (
                        <div className="ObjectDetails-event-row">
                            <div>
                                <span>{t("details.rise")}</span>
                                <strong>{formatEvent(riseSet.rise)}</strong>
                            </div>
                            <div>
                                <span>{t("details.transit")}</span>
                                <strong>{formatEvent(riseSet.transit)}</strong>
                            </div>
                            <div>
                                <span>{t("details.set")}</span>
                                <strong>{formatEvent(riseSet.set)}</strong>
                            </div>
                        </div>
                    )}
                    {riseSet.transitAltitude !== null && (
                        <Typography.Text type="secondary" className="ObjectDetails-note">
                            {t("details.transitAltitude")}: {formatAngle(riseSet.transitAltitude, true)} ·{" "}
                            {t("details.nextDay", {
                                time: formatDateTime(dayStart, place.timeZone, locale, hourCycle),
                            })}
                        </Typography.Text>
                    )}
                </div>
            )}

            {brightest.length > 0 && (
                <div className="ObjectDetails-stars">
                    {brightest.map(s => (
                        <Button key={s.hip} size="small" onClick={() => onSelect({ type: "star", hip: s.hip })}>
                            <ObjectIcon kind="star" bv={s.bv} size={14} />
                            {s.name ?? s.designation ?? `HIP ${s.hip}`}
                        </Button>
                    ))}
                </div>
            )}

            {solarId && isOrreryBodyId(solarId) && onShowSolarSystem && (
                <Button icon={<IconPlanet size={16} aria-hidden />} onClick={() => onShowSolarSystem(solarId)}>
                    {t("details.showSolarSystem")}
                </Button>
            )}

            {constellationId && onShowFigure && (
                <Button icon={<IconChartDots3 size={16} aria-hidden />} onClick={() => onShowFigure(constellationId)}>
                    {t("details.showFigure")}
                </Button>
            )}
        </div>
    );
};

ObjectDetails = styled(ObjectDetails)`
    display: flex;
    flex-direction: column;
    gap: 12px;
    .ObjectDetails-header {
        display: flex;
        align-items: center;
        gap: 12px;
    }
    .ObjectDetails-title {
        flex: 1;
        min-width: 0;
        h4 {
            margin: 0;
            overflow-wrap: anywhere;
        }
    }
    .ObjectDetails-rows {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 4px 16px;
        margin: 0;
        dt {
            opacity: 0.65;
        }
        dd {
            margin: 0;
            font-variant-numeric: tabular-nums;
            text-align: right;
        }
    }
    .ObjectDetails-events {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .ObjectDetails-event-row {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        > div {
            display: flex;
            flex-direction: column;
            align-items: center;
            padding: 8px 4px;
            border-radius: 8px;
            background: rgba(127, 127, 127, 0.1);
            span {
                font-size: 12px;
                opacity: 0.7;
            }
            strong {
                font-size: 16px;
                font-variant-numeric: tabular-nums;
            }
        }
    }
    .ObjectDetails-note {
        font-size: 12px;
    }
    .ObjectDetails-stars {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        button {
            display: inline-flex;
            align-items: center;
            gap: 4px;
        }
    }
`;

export { ObjectDetails };
