import { faBackward, faClock, faPause, faPlay, faStepBackward, faStepForward } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Button, DatePicker, Select, Space, Tooltip } from "antd";
import classNames from "classnames";
import dayjs, { type Dayjs } from "dayjs";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import { getZonedParts, zonedTimeToInstant } from "../Astronomy/Zoned.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";
import type { HourCycle } from "../Utilities/Format.ts";

/** The speeds of the running time: sky seconds per real second. */
const timeSpeeds = [
    { value: 1, key: "speedRealtime" },
    { value: 60, key: "speedMinute" },
    { value: 600, key: "speedTenMinutes" },
    { value: 3600, key: "speedHour" },
    { value: 86400, key: "speedDay" },
] as const;

/** The steps of the step buttons in milliseconds. */
const timeSteps = [
    { value: 600000, key: "minutes10" },
    { value: 3600000, key: "hour1" },
    { value: 86400000, key: "day1" },
    { value: 86164091, key: "siderealDay" },
    { value: 604800000, key: "week1" },
] as const;

/** The props for the {@link TimeBar} component. */
type TimeBarProps = {
    time: Date;
    timeZone: string;
    hourCycle: HourCycle;
    /** The time follows the clock. */
    live: boolean;
    /** The running direction: 1 forward, −1 backward, 0 stopped. */
    running: -1 | 0 | 1;
    speed: number;
    step: number;
    onTimeChange: (time: Date) => void;
    onNow: () => void;
    onRunningChange: (running: -1 | 0 | 1) => void;
    onSpeedChange: (speed: number) => void;
    onStepChange: (step: number) => void;
} & BaseProps;

/**
 * The time controls: the date and time at the place, steps back and forward, running the time at a chosen speed
 * in either direction and returning to the current time.
 */
let TimeBar = ({
    className,
    time,
    timeZone,
    hourCycle,
    live,
    running,
    speed,
    step,
    onTimeChange,
    onNow,
    onRunningChange,
    onSpeedChange,
    onStepChange,
}: TimeBarProps) => {
    const { t } = useTranslation();

    // The picker works in the browser's time zone: show the wall-clock time of the place as such.
    const parts = getZonedParts(time, timeZone);
    const value = dayjs(new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second));

    const pick = (picked: Dayjs | null) => {
        if (!picked) {
            return;
        }
        onTimeChange(
            zonedTimeToInstant(
                { year: picked.year(), month: picked.month() + 1, day: picked.date() },
                timeZone,
                picked.hour(),
                picked.minute()
            )
        );
    };

    const stepText = t(`time.${timeSteps.find(s => s.value === step)?.key ?? "hour1"}`);

    return (
        <div className={classNames(TimeBar.name, className)}>
            <DatePicker
                className="TimeBar-picker"
                aria-label={t("time.pickTime")}
                value={value}
                onChange={pick}
                showTime={{ format: hourCycle === "h12" ? "hh:mm A" : "HH:mm" }}
                format={hourCycle === "h12" ? "YYYY-MM-DD hh:mm A" : "YYYY-MM-DD HH:mm"}
                allowClear={false}
                needConfirm={false}
            />
            <Space.Compact>
                <Tooltip title={t("time.stepBack", { step: stepText })}>
                    <Button
                        icon={<FontAwesomeIcon icon={faStepBackward} />}
                        aria-label={t("time.stepBack", { step: stepText })}
                        onClick={() => onTimeChange(new Date(time.getTime() - step))}
                    />
                </Tooltip>
                <Select
                    aria-label={t("time.stepUnit")}
                    value={step}
                    onChange={onStepChange}
                    options={timeSteps.map(s => ({ value: s.value, label: t(`time.${s.key}`) }))}
                    popupMatchSelectWidth={false}
                    className="TimeBar-step"
                />
                <Tooltip title={t("time.stepForward", { step: stepText })}>
                    <Button
                        icon={<FontAwesomeIcon icon={faStepForward} />}
                        aria-label={t("time.stepForward", { step: stepText })}
                        onClick={() => onTimeChange(new Date(time.getTime() + step))}
                    />
                </Tooltip>
            </Space.Compact>
            <Space.Compact>
                <Tooltip title={t("time.backward")}>
                    <Button
                        icon={<FontAwesomeIcon icon={faBackward} />}
                        aria-label={t("time.backward")}
                        type={running === -1 ? "primary" : "default"}
                        onClick={() => onRunningChange(running === -1 ? 0 : -1)}
                    />
                </Tooltip>
                <Tooltip title={running === 0 ? t("time.play") : t("time.pause")}>
                    <Button
                        icon={<FontAwesomeIcon icon={running === 0 ? faPlay : faPause} />}
                        aria-label={running === 0 ? t("time.play") : t("time.pause")}
                        type={running === 1 ? "primary" : "default"}
                        onClick={() => onRunningChange(running === 0 ? 1 : 0)}
                    />
                </Tooltip>
                <Select
                    aria-label={t("time.speed")}
                    value={speed}
                    onChange={onSpeedChange}
                    options={timeSpeeds.map(s => ({ value: s.value, label: t(`time.${s.key}`) }))}
                    popupMatchSelectWidth={false}
                    className="TimeBar-speed"
                />
            </Space.Compact>
            <Tooltip title={live ? t("time.live") : t("time.now")}>
                <Button icon={<FontAwesomeIcon icon={faClock} />} type={live ? "primary" : "default"} onClick={onNow}>
                    {t("time.now")}
                </Button>
            </Tooltip>
            <span className="TimeBar-zone">{timeZone.replace(/_/g, " ")}</span>
        </div>
    );
};

TimeBar = styled(TimeBar)`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
    .TimeBar-picker {
        width: 190px;
    }
    .TimeBar-step {
        min-width: 90px;
    }
    .TimeBar-speed {
        min-width: 100px;
    }
    .TimeBar-zone {
        font-size: 12px;
        opacity: 0.65;
    }
`;

export { TimeBar, timeSpeeds, timeSteps };
