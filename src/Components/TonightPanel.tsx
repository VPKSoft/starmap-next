import { IconMoonStars, IconSunrise, IconSunset } from "@tabler/icons-react";
import { Tag, Typography } from "antd";
import classNames from "classnames";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import {
    getMoonPhaseAngle,
    getRiseSet,
    getSkyCondition,
    getTwilights,
    type ObserverPlace,
    type SkyFrame,
    type SolarSystemId,
    type SolarSystemObject,
    type TwilightKind,
} from "../Astronomy/Sky.ts";
import { toCalendarDate, toIsoDate, zonedTimeToInstant } from "../Astronomy/Zoned.ts";
import { useSkyNames } from "../Hooks/UseSkyNames.ts";
import type { SkyObjectRef } from "../Map/SkyObjects.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";
import { formatAngle } from "../Utilities/Angles.ts";
import { formatNumber, formatTime, type HourCycle } from "../Utilities/Format.ts";
import { ObjectIcon } from "./ObjectIcon.tsx";

/** The props for the {@link TonightPanel} component. */
type TonightPanelProps = {
    frame: SkyFrame;
    solarSystem: SolarSystemObject[];
    place: ObserverPlace & { timeZone: string; name: string };
    hourCycle: HourCycle;
    onPick: (ref: SkyObjectRef) => void;
} & BaseProps;

const planetIds: SolarSystemId[] = ["mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune"];

const moonPhaseKeys = [
    "newMoon",
    "waxingCrescent",
    "firstQuarter",
    "waxingGibbous",
    "fullMoon",
    "waningGibbous",
    "lastQuarter",
    "waningCrescent",
] as const;

/** An overview of the night: the sky now, the Sun, the twilights, the Moon and the planets. */
let TonightPanel = ({ className, frame, solarSystem, place, hourCycle, onPick }: TonightPanelProps) => {
    const { t, i18n } = useTranslation();
    const locale = i18n.language;
    const { solarSystemName } = useSkyNames();
    const time = frame.time.date;
    const day = toCalendarDate(time, place.timeZone);
    const dayKey = toIsoDate(day);

    // The events of the local day (from midnight) and the twilights of the evening (from noon).
    // biome-ignore lint/correctness/useExhaustiveDependencies: the day is identified by its key.
    const events = React.useMemo(() => {
        const midnight = zonedTimeToInstant(day, place.timeZone);
        const noon = zonedTimeToInstant(day, place.timeZone, 12);
        const riseSet = Object.fromEntries(
            (["sun", "moon", ...planetIds] as SolarSystemId[]).map(id => [id, getRiseSet({ id }, midnight, place)])
        );
        return { riseSet, twilights: getTwilights(noon, place) };
    }, [dayKey, place]);

    const format = (value: Date | null) => formatTime(value, place.timeZone, locale, hourCycle);
    const sun = solarSystem.find(o => o.id === "sun");
    const moon = solarSystem.find(o => o.id === "moon");
    const sunAltitude = sun ? frame.toHorizontal(sun.position).altitude : 0;
    const condition = getSkyCondition(sunAltitude);
    const phaseAngle = getMoonPhaseAngle(time);
    const phaseKey = moonPhaseKeys[Math.round((((phaseAngle % 360) + 360) % 360) / 45) % 8];

    return (
        <div className={classNames(TonightPanel.name, className)}>
            <section>
                <Typography.Title level={5}>{t("tonight.sky")}</Typography.Title>
                <div className="TonightPanel-condition">
                    <IconMoonStars size={20} aria-hidden />
                    <span>{t(`tonight.conditions.${condition}`)}</span>
                    <Tag>
                        {t("tonight.sun")} {formatAngle(sunAltitude, true)}
                    </Tag>
                </div>
            </section>

            <section>
                <Typography.Title level={5}>{t("tonight.sun")}</Typography.Title>
                <div className="TonightPanel-pair">
                    <div>
                        <IconSunrise size={20} aria-hidden />
                        <span>{t("tonight.sunrise")}</span>
                        <strong>{format(events.riseSet.sun.rise)}</strong>
                    </div>
                    <div>
                        <IconSunset size={20} aria-hidden />
                        <span>{t("tonight.sunset")}</span>
                        <strong>{format(events.riseSet.sun.set)}</strong>
                    </div>
                </div>
                <table className="TonightPanel-twilights">
                    <thead>
                        <tr>
                            <th>{t("tonight.twilights")}</th>
                            <th>{t("tonight.dusk")}</th>
                            <th>{t("tonight.dawn")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {(["civil", "nautical", "astronomical"] as TwilightKind[]).map(kind => (
                            <tr key={kind}>
                                <td>{t(`tonight.${kind}`)}</td>
                                <td>{format(events.twilights[kind].dusk)}</td>
                                <td>{format(events.twilights[kind].dawn)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </section>

            <section>
                <Typography.Title level={5}>{t("tonight.moon")}</Typography.Title>
                <button
                    type="button"
                    className="TonightPanel-row"
                    onClick={() => onPick({ type: "solar", id: "moon" })}
                >
                    <ObjectIcon kind="moon" solarId="moon" size={32} />
                    <div className="TonightPanel-row-text">
                        <strong>{t(`details.moonPhases.${phaseKey}`)}</strong>
                        <span>
                            {t("details.illumination")} {formatNumber((moon?.illumination ?? 0) * 100, locale, 0)} %
                        </span>
                    </div>
                    <div className="TonightPanel-row-times">
                        <span>
                            {t("tonight.moonrise")} {format(events.riseSet.moon.rise)}
                        </span>
                        <span>
                            {t("tonight.moonset")} {format(events.riseSet.moon.set)}
                        </span>
                    </div>
                </button>
            </section>

            <section>
                <Typography.Title level={5}>{t("tonight.planets")}</Typography.Title>
                {planetIds.map(id => {
                    const o = solarSystem.find(p => p.id === id);
                    if (!o) {
                        return null;
                    }
                    const altitude = frame.toHorizontal(o.position).altitude;
                    const times = events.riseSet[id];
                    const up = altitude > 0;
                    return (
                        <button
                            type="button"
                            key={id}
                            className="TonightPanel-row"
                            onClick={() => onPick({ type: "solar", id })}
                        >
                            <ObjectIcon kind="planet" solarId={id} size={28} />
                            <div className="TonightPanel-row-text">
                                <strong>{solarSystemName(id)}</strong>
                                <span>
                                    {formatNumber(o.magnitude, locale, 1)} mag · {formatAngle(altitude, true)}
                                </span>
                            </div>
                            <div className="TonightPanel-row-times">
                                <Tag color={up ? "green" : "default"}>
                                    {up ? t("tonight.upNow") : t("tonight.down")}
                                </Tag>
                                <span>
                                    {times.alwaysUp
                                        ? t("details.alwaysUp")
                                        : times.alwaysDown
                                          ? t("details.alwaysDown")
                                          : `↑ ${format(times.rise)} ↓ ${format(times.set)}`}
                                </span>
                            </div>
                        </button>
                    );
                })}
            </section>
        </div>
    );
};

TonightPanel = styled(TonightPanel)`
    display: flex;
    flex-direction: column;
    gap: 18px;
    section h5 {
        margin: 0 0 8px;
    }
    .TonightPanel-condition {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .TonightPanel-pair {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        > div {
            display: flex;
            flex-direction: column;
            align-items: center;
            padding: 8px;
            border-radius: 8px;
            background: rgba(127, 127, 127, 0.1);
            span {
                font-size: 12px;
                opacity: 0.7;
            }
            strong {
                font-size: 18px;
                font-variant-numeric: tabular-nums;
            }
        }
    }
    .TonightPanel-twilights {
        width: 100%;
        margin-top: 8px;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
        th {
            font-weight: 500;
            opacity: 0.65;
            font-size: 12px;
            text-align: right;
            &:first-child {
                text-align: left;
            }
        }
        td {
            text-align: right;
            padding: 2px 0;
            &:first-child {
                text-align: left;
            }
        }
    }
    .TonightPanel-row {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 6px 8px;
        border: none;
        border-radius: 8px;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
        &:hover,
        &:focus-visible {
            background: rgba(127, 127, 127, 0.14);
        }
    }
    .TonightPanel-row-text {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-width: 0;
        span {
            font-size: 12px;
            opacity: 0.7;
        }
    }
    .TonightPanel-row-times {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        .ant-tag {
            margin: 0;
        }
    }
`;

export { TonightPanel };
