/** Formatting of sky coordinates and angles. */

const pad = (value: number, digits = 2) => String(value).padStart(digits, "0");

/** Splits a positive value into whole units, minutes and seconds (rounded to the decimals of the seconds). */
const sexagesimal = (value: number, secondDecimals = 0) => {
    const f = 10 ** secondDecimals;
    let total = Math.round(Math.abs(value) * 3600 * f);
    const seconds = (total % (60 * f)) / f;
    total = Math.floor(total / (60 * f));
    const minutes = total % 60;
    const whole = Math.floor(total / 60);
    return { whole, minutes, seconds };
};

/** Formats a right ascension in degrees as hours, e.g. `06h 45m 09s`. */
const formatRightAscension = (degrees: number) => {
    const { whole, minutes, seconds } = sexagesimal((((degrees % 360) + 360) % 360) / 15);
    return `${pad(whole % 24)}h ${pad(minutes)}m ${pad(seconds)}s`;
};

/** Formats a declination, e.g. `−16° 42′ 58″`. */
const formatDeclination = (degrees: number) => {
    const { whole, minutes, seconds } = sexagesimal(degrees);
    return `${degrees < 0 ? "−" : "+"}${pad(whole)}° ${pad(minutes)}′ ${pad(seconds)}″`;
};

/** Formats an angle in degrees with one decimal, e.g. `123.4°`; with `signed`, a plus sign for positive values. */
const formatAngle = (degrees: number, signed = false) =>
    `${signed && degrees > 0 ? "+" : degrees < 0 ? "−" : ""}${Math.abs(degrees).toFixed(1)}°`;

/** Formats a small angle given in arc seconds as arc minutes or seconds, e.g. `31′ 30″` or `42.1″`. */
const formatArcSeconds = (arcSeconds: number) => {
    if (arcSeconds >= 60) {
        const minutes = Math.floor(arcSeconds / 60);
        return `${minutes}′ ${pad(Math.round(arcSeconds - minutes * 60))}″`;
    }
    return `${arcSeconds.toFixed(1)}″`;
};

/** The compass direction names (keys of the `cardinals` translations) from the north clockwise. */
const compassKeys = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;

/** Gets the compass direction key of an azimuth. */
const compassKey = (azimuth: number) => compassKeys[Math.round((((azimuth % 360) + 360) % 360) / 45) % 8];

export { compassKey, compassKeys, formatAngle, formatArcSeconds, formatDeclination, formatRightAscension };
