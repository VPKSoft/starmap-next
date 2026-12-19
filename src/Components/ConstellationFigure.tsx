import classNames from "classnames";
import { geoDistance, geoPath, geoStereographic } from "d3-geo";
import * as React from "react";
import { styled } from "styled-components";
import { constellationFigures, type SkyPoint, type Star } from "../Data/Catalog.ts";
import {
    getConstellationOutline,
    getConstellationShape,
    getConstellationStars,
    getStarsNear,
} from "../Map/ConstellationGeometry.ts";
import { starColor } from "../Map/SkyRenderer.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";

/** The drawing options of the {@link ConstellationFigure}. */
type ConstellationFigureOptions = {
    /** The turn of the figure in degrees, clockwise. */
    rotation: number;
    /** Draws the figure as on a celestial globe (east to the right) instead of as in the sky. */
    mirror: boolean;
    /** Labels the stars with their names. */
    starNames: boolean;
    /** Draws the IAU boundaries. */
    boundaries: boolean;
    /** Draws the other stars around the figure. */
    fieldStars: boolean;
};

/** The props for the {@link ConstellationFigure} component. */
type ConstellationFigureProps = {
    /** The abbreviation of the constellation. */
    id: string;
    options: ConstellationFigureOptions;
    /** Draws the figure in the colors of a dark sky; otherwise as a chart on paper. */
    darkMode: boolean;
    /** The star to highlight. */
    highlight: number | null;
    /** Occurs when the pointer moves onto a star or off the stars. */
    onHoverStar: (star: Star | null) => void;
    /** An accessible description of the figure. */
    label: string;
} & BaseProps;

/** The size of the drawing in SVG units; the SVG scales to its box. */
const size = 600;
const padding = 36;

/** The radius of a star dot from its magnitude. */
const starRadius = (mag: number) => Math.max(0.9, 6.2 - mag * 0.95);

/** The label of a star: its proper name, else its Bayer or Flamsteed designation without the constellation. */
const starLabel = (star: Star) => star.name ?? star.designation?.split(" ")[0] ?? "";

/** Finds the star at a figure line corner. */
const findStar = (stars: Star[], point: SkyPoint) => {
    let best: Star | null = null;
    let bestDistance = 0.1 * (Math.PI / 180);
    for (const s of stars) {
        const d = geoDistance(point, [s.ra, s.dec]);
        if (d < bestDistance) {
            best = s;
            bestDistance = d;
        }
    }
    return best;
};

/**
 * Draws one constellation on its own: the figure, the boundaries and the stars, centered and scaled to fill
 * the box, turned and mirrored as asked.
 */
let ConstellationFigure = ({
    className,
    id,
    options,
    darkMode,
    highlight,
    onHoverStar,
    label,
}: ConstellationFigureProps) => {
    const shape = getConstellationShape(id);

    // The stars around the constellation and those of the figure lines.
    const field = React.useMemo(() => (shape ? getStarsNear(shape.center, shape.radius * 1.6 + 2) : []), [shape]);
    const memberHips = React.useMemo(() => new Set(getConstellationStars(id).map(s => s.hip)), [id]);
    const figureStars = React.useMemo(() => {
        const result = new Map<number, Star>();
        for (const line of constellationFigures[id] ?? []) {
            for (const point of line) {
                const star = findStar(field, point);
                if (star) {
                    result.set(star.hip, star);
                }
            }
        }
        return result;
    }, [id, field]);

    const projection = React.useMemo(() => {
        if (!shape) {
            return null;
        }
        const outline = { type: "MultiLineString" as const, coordinates: getConstellationOutline(id) };
        return geoStereographic()
            .rotate([-shape.center[0], -shape.center[1]])
            .reflectX(!options.mirror)
            .angle(options.rotation)
            .clipAngle(100)
            .fitExtent(
                [
                    [padding, padding],
                    [size - padding, size - padding],
                ],
                outline
            );
    }, [id, shape, options.mirror, options.rotation]);

    if (!shape || !projection) {
        return null;
    }

    const path = geoPath(projection);
    const lines = path({ type: "MultiLineString", coordinates: constellationFigures[id] ?? [] }) ?? "";
    const bounds = path({ type: "MultiLineString", coordinates: getConstellationOutline(id) });

    // The faint field stars first, so the bright ones and the figure stars are drawn over them.
    const dots = field
        .filter(s => options.fieldStars || memberHips.has(s.hip) || figureStars.has(s.hip))
        .map(s => ({ star: s, p: projection([s.ra, s.dec]) }))
        .filter(
            (d): d is { star: Star; p: [number, number] } =>
                d.p !== null && d.p[0] > -10 && d.p[0] < size + 10 && d.p[1] > -10 && d.p[1] < size + 10
        )
        .reverse();

    // The labels of the brightest stars first; a label that would cover an earlier one is left out, except the
    // label of the highlighted star.
    const candidates = options.starNames
        ? dots.filter(d => figureStars.has(d.star.hip) || (d.star.name && memberHips.has(d.star.hip)))
        : [];
    const highlighted = dots.find(d => d.star.hip === highlight);
    const boxes: [number, number, number, number][] = [];
    const labels: { star: Star; x: number; y: number; text: string }[] = [];
    for (const d of [...(highlighted ? [highlighted] : []), ...candidates.reverse()]) {
        const text = starLabel(d.star);
        if (!text || labels.some(l => l.star.hip === d.star.hip)) {
            continue;
        }
        const r = starRadius(d.star.mag);
        const x = d.p[0] + r + 3;
        const y = d.p[1] - r - 2;
        const box: [number, number, number, number] = [x, y - 12, x + text.length * 7.2, y + 2];
        const free = !boxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
        if (free || d === highlighted) {
            boxes.push(box);
            labels.push({ star: d.star, x, y, text });
        }
    }

    return (
        <svg
            className={classNames(ConstellationFigure.name, className, darkMode ? "dark" : "light")}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={label}
            onPointerLeave={() => onHoverStar(null)}
        >
            <defs>
                <radialGradient id="ConstellationFigure-sky" cx="50%" cy="45%" r="75%">
                    <stop offset="0%" className="sky-center" />
                    <stop offset="100%" className="sky-edge" />
                </radialGradient>
            </defs>
            <rect className="sky" width={size} height={size} rx={14} />
            {options.boundaries && bounds && <path className="bounds" d={bounds} />}
            <path className="lines" d={lines} />
            {dots.map(({ star, p }) => {
                const member = memberHips.has(star.hip) || figureStars.has(star.hip);
                const r = starRadius(star.mag);
                return (
                    <g
                        key={star.hip}
                        className={classNames("star", {
                            member,
                            figure: figureStars.has(star.hip),
                            highlight: star.hip === highlight,
                        })}
                        transform={`translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`}
                        onPointerEnter={() => onHoverStar(star)}
                        onClick={() => onHoverStar(star)}
                    >
                        <circle className="hit" r={Math.max(r + 3, 7)} />
                        <circle
                            className="dot"
                            r={r}
                            style={darkMode && member ? { fill: starColor(star.bv) } : undefined}
                        />
                        {star.hip === highlight && <circle className="ring" r={r + 5} />}
                    </g>
                );
            })}
            {labels.map(({ star, x, y, text }) => (
                <text key={`label-${star.hip}`} className={classNames("label", { named: !!star.name })} x={x} y={y}>
                    {text}
                </text>
            ))}
        </svg>
    );
};

ConstellationFigure = styled(ConstellationFigure)`
    display: block;
    width: 100%;
    height: 100%;
    user-select: none;
    touch-action: manipulation;
    .sky {
        fill: url(#ConstellationFigure-sky);
    }
    .lines {
        fill: none;
        stroke-width: 1.6;
        stroke-linejoin: round;
        stroke-linecap: round;
    }
    .bounds {
        fill: none;
        stroke-width: 1;
        stroke-dasharray: 5 4;
    }
    .star {
        cursor: pointer;
        .hit {
            fill: transparent;
        }
        .ring {
            fill: none;
            stroke-width: 1.5;
        }
    }
    .label {
        font-size: 13px;
        paint-order: stroke;
        stroke-width: 3px;
        stroke-linejoin: round;
        pointer-events: none;
        &.named {
            font-weight: 600;
        }
    }
    &.dark {
        .sky-center {
            stop-color: #142452;
        }
        .sky-edge {
            stop-color: #060b1c;
        }
        .lines {
            stroke: rgba(130, 170, 255, 0.7);
        }
        .bounds {
            stroke: rgba(255, 200, 120, 0.45);
        }
        .dot {
            fill: rgba(200, 210, 235, 0.45);
        }
        .member .dot {
            fill: #f4f6ff;
        }
        .ring {
            stroke: #ffd666;
        }
        .label {
            fill: #e6ecff;
            stroke: #0a1230;
        }
    }
    /* The paper chart of the original Starmap: black lines and blue stars on white. */
    &.light {
        .sky-center,
        .sky-edge {
            stop-color: #ffffff;
        }
        .sky {
            stroke: #d9d9d9;
        }
        .lines {
            stroke: #1f1f1f;
        }
        .bounds {
            stroke: #fa8c16;
        }
        .dot {
            fill: #bfc8dc;
        }
        .member .dot {
            fill: #1d39c4;
        }
        .ring {
            stroke: #fa541c;
        }
        .label {
            fill: #237804;
            stroke: #ffffff;
        }
    }
`;

export type { ConstellationFigureOptions };
export { ConstellationFigure };
