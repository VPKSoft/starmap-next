import classNames from "classnames";
import * as React from "react";
import { styled } from "styled-components";
import {
    type EclipticVector,
    getOrbitLine,
    getOrreryPositions,
    type OrreryBodyId,
    orreryGroup,
    orreryGroups,
} from "../Astronomy/Orrery.ts";
import { getObjectIconImage } from "../Map/ObjectIcons.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";

/** How the distances from the center are drawn: to scale, or compressed by the square root to fit everything. */
type DistanceScale = "linear" | "compressed";

/** The view of the solar system. */
type SolarSystemViewOptions = {
    /** The tilt of the view from above the north ecliptic pole (0°) to the edge of the ecliptic plane (90°). */
    tilt: number;
    /** The turn of the view around the ecliptic pole (degrees). */
    rotation: number;
    /** The distance from the center to the edge of the view (AU). */
    extent: number;
    scale: DistanceScale;
    /** The body at the center of the view. */
    center: "sun" | "earth";
    orbits: boolean;
    labels: boolean;
    dwarfPlanets: boolean;
    minorBodies: boolean;
};

/** The limits of the view. */
const solarSystemLimits = { extent: { min: 0.1, max: 1500 }, tilt: { min: 0, max: 90 } } as const;

/** The props for the {@link SolarSystemDiagram} component. */
type SolarSystemDiagramProps = {
    time: Date;
    options: SolarSystemViewOptions;
    selected: OrreryBodyId | null;
    onSelect: (id: OrreryBodyId) => void;
    /** Occurs when the pointer moves over a body or off it. */
    onHover?: (id: OrreryBodyId | null) => void;
    onOptionsChange: (update: Partial<SolarSystemViewOptions>) => void;
    /** Gets the name of a body for its label. */
    nameOf: (id: OrreryBodyId) => string;
    /** The accessible description of the drawing. */
    label: string;
    /** The text of the scale bar, e.g. `{value} AU`. */
    scaleText: (au: number) => string;
} & BaseProps;

const degrees = Math.PI / 180;

/** The colors of the bodies and their orbits, after the original StarMap. */
const bodyColors: Partial<Record<OrreryBodyId, string>> = {
    sun: "#ffd23f",
    mercury: "#c9c3ba",
    venus: "#e8cf8a",
    earth: "#6f8cff",
    mars: "#e6744c",
    jupiter: "#d9b38c",
    saturn: "#e8d08a",
    uranus: "#8fd8e6",
    neptune: "#6b8cff",
};

const colorOf = (id: OrreryBodyId) => bodyColors[id] ?? (orreryGroup(id) === "dwarfPlanets" ? "#b9a8e8" : "#9aa3ad");

/** The drawn size of a body (pixels): growing with the logarithm of its radius, not to scale. */
const iconSize = (id: OrreryBodyId) => {
    switch (id) {
        case "sun":
            return 30;
        case "jupiter":
            return 24;
        case "saturn":
            return 30;
        case "uranus":
        case "neptune":
            return 19;
        case "earth":
        case "venus":
            return 16;
        case "mars":
        case "mercury":
            return 13;
        default:
            return orreryGroup(id) === "dwarfPlanets" ? 11 : 9;
    }
};

/** The radii of the distance rings (AU). */
const ringDistances = [0.5, 1, 2, 5, 10, 20, 30, 50, 100, 200, 500, 1000];

/** The lengths of the scale bar (AU). */
const scaleBarLengths = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A drawn body for the pointer. */
type Hit = { id: OrreryBodyId; x: number; y: number; r: number };

/**
 * The solar system from outside: the Sun, the planets and the dwarf planets on their orbits at the time, turned
 * and tilted freely. Drag to turn, scroll or pinch to zoom, click a body to pick it; the arrow keys turn and tilt,
 * + and − zoom.
 */
let SolarSystemDiagram = ({
    className,
    time,
    options,
    selected,
    onSelect,
    onHover,
    onOptionsChange,
    nameOf,
    label,
    scaleText,
}: SolarSystemDiagramProps) => {
    const canvasRef = React.useRef<HTMLCanvasElement>(null);
    const [size, setSize] = React.useState({ width: 0, height: 0 });
    const [iconsLoaded, setIconsLoaded] = React.useState(0);
    const [hovered, setHovered] = React.useState<OrreryBodyId | null>(null);
    const hits = React.useRef<Hit[]>([]);
    const optionsRef = React.useRef(options);
    optionsRef.current = options;

    React.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        const observer = new ResizeObserver(() =>
            setSize(current =>
                current.width === canvas.clientWidth && current.height === canvas.clientHeight
                    ? current
                    : { width: canvas.clientWidth, height: canvas.clientHeight }
            )
        );
        observer.observe(canvas);
        return () => observer.disconnect();
    }, []);

    const ids = React.useMemo<OrreryBodyId[]>(
        () => [
            "sun",
            ...orreryGroups.planets,
            ...(options.dwarfPlanets ? orreryGroups.dwarfPlanets : []),
            ...(options.minorBodies ? orreryGroups.minorBodies : []),
        ],
        [options.dwarfPlanets, options.minorBodies]
    );
    const positions = React.useMemo(() => getOrreryPositions(time, ids), [time, ids]);

    // biome-ignore lint/correctness/useExhaustiveDependencies: the icons redraw once loaded.
    React.useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        const { width, height } = size;
        if (!canvas || !ctx || width === 0 || height === 0) {
            return;
        }
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const background = ctx.createRadialGradient(
            width / 2,
            height / 2,
            0,
            width / 2,
            height / 2,
            Math.hypot(width, height) / 2
        );
        background.addColorStop(0, "#0d1838");
        background.addColorStop(1, "#03060f");
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, width, height);

        const { tilt, rotation, extent, scale: distanceScale, center } = options;
        const compressed = distanceScale === "compressed";
        const radial = (r: number) => (compressed ? Math.sqrt(r) : r);
        const origin = center === "earth" ? (positions.get("earth") ?? [0, 0, 0]) : [0, 0, 0];
        const pixels = (Math.min(width, height) / 2 - 24) / radial(extent);
        const cx = width / 2;
        const cy = height / 2;
        const cr = Math.cos(rotation * degrees);
        const sr = Math.sin(rotation * degrees);
        const ct = Math.cos(tilt * degrees);
        const st = Math.sin(tilt * degrees);

        /** Projects an ecliptic point to the screen: x, y and the depth toward the viewer. */
        const project = (v: EclipticVector): [number, number, number] => {
            let x = v[0] - origin[0];
            let y = v[1] - origin[1];
            let z = v[2] - origin[2];
            if (compressed) {
                const r = Math.hypot(x, y, z);
                if (r > 0) {
                    const k = Math.sqrt(r) / r;
                    x *= k;
                    y *= k;
                    z *= k;
                }
            }
            const x1 = x * cr - y * sr;
            const y1 = x * sr + y * cr;
            return [cx + x1 * pixels, cy - (y1 * ct + z * st) * pixels, -y1 * st + z * ct];
        };

        ctx.lineJoin = "round";
        ctx.font = "12px system-ui, sans-serif";

        // The distance rings in the ecliptic plane around the Sun, spaced apart on the screen.
        let lastRing = 0;
        ctx.strokeStyle = "rgba(140, 170, 255, 0.16)";
        ctx.fillStyle = "rgba(170, 195, 255, 0.55)";
        ctx.lineWidth = 1;
        for (const r of ringDistances) {
            const radiusPx = radial(r) * pixels;
            if (r > extent * 1.5 || radiusPx - lastRing < 34) {
                continue;
            }
            lastRing = radiusPx;
            ctx.beginPath();
            for (let k = 0; k <= 96; k++) {
                const a = (2 * Math.PI * k) / 96;
                const [x, y] = project([r * Math.cos(a), r * Math.sin(a), 0]);
                k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
            }
            ctx.stroke();
            const [lx, ly] = project([r * Math.cos(-0.25 * Math.PI), r * Math.sin(-0.25 * Math.PI), 0]);
            ctx.fillText(scaleText(r), lx + 3, ly - 3);
        }

        // The direction of the vernal equinox (γ).
        const equinoxDistance = compressed ? extent * 0.9 : extent * 0.95;
        const [sx, sy] = project([0, 0, 0]);
        const [ex, ey] = project([equinoxDistance, 0, 0]);
        ctx.save();
        ctx.setLineDash([2, 5]);
        ctx.strokeStyle = "rgba(170, 195, 255, 0.35)";
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = "rgba(170, 195, 255, 0.7)";
        ctx.fillText("γ", ex + 4, ey + 4);

        // The orbits: the part south of the ecliptic fainter.
        if (options.orbits) {
            for (const id of ids) {
                const line = getOrbitLine(id, time);
                if (!line) {
                    continue;
                }
                const north = new Path2D();
                const south = new Path2D();
                let previous = project(line[0]);
                for (let k = 1; k < line.length; k++) {
                    const point = project(line[k]);
                    const path = line[k - 1][2] + line[k][2] >= 0 ? north : south;
                    path.moveTo(previous[0], previous[1]);
                    path.lineTo(point[0], point[1]);
                    previous = point;
                }
                const isSelected = id === selected;
                const group = orreryGroup(id);
                ctx.save();
                ctx.strokeStyle = colorOf(id);
                ctx.lineWidth = isSelected ? 2 : 1;
                if (group !== "planets") {
                    ctx.setLineDash([4, 4]);
                }
                ctx.globalAlpha = isSelected ? 0.95 : 0.5;
                ctx.stroke(north);
                ctx.globalAlpha = isSelected ? 0.5 : 0.22;
                ctx.stroke(south);
                ctx.restore();
            }
        }

        // The bodies from the farthest to the nearest, with a line down to the ecliptic plane when tilted.
        const drawn = ids
            .map(id => {
                const p = positions.get(id) ?? ([0, 0, 0] as EclipticVector);
                return { id, p, screen: project(p) };
            })
            .sort((a, b) => a.screen[2] - b.screen[2]);
        const newHits: Hit[] = [];
        const redraw = () => setIconsLoaded(n => n + 1);
        for (const { id, p, screen } of drawn) {
            const [x, y] = screen;
            if (tilt > 3 && id !== "sun") {
                const [fx, fy] = project([p[0], p[1], 0]);
                if (Math.hypot(fx - x, fy - y) > 2) {
                    ctx.strokeStyle = colorOf(id);
                    ctx.globalAlpha = 0.45;
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                    ctx.lineTo(fx, fy);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(fx, fy, 1.5, 0, 2 * Math.PI);
                    ctx.fillStyle = colorOf(id);
                    ctx.fill();
                    ctx.globalAlpha = 1;
                }
            }
            const s = iconSize(id);
            const image = getObjectIconImage(id, redraw);
            if (image) {
                ctx.drawImage(image, x - s / 2, y - s / 2, s, s);
            } else {
                ctx.fillStyle = colorOf(id);
                ctx.beginPath();
                ctx.arc(x, y, s / 3, 0, 2 * Math.PI);
                ctx.fill();
            }
            if (id === selected || id === hovered) {
                ctx.strokeStyle = id === selected ? "#7fb0ff" : "rgba(255, 255, 255, 0.6)";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(x, y, s / 2 + 4, 0, 2 * Math.PI);
                ctx.stroke();
                ctx.lineWidth = 1;
            }
            newHits.push({ id, x, y, r: Math.max(s / 2 + 2, 9) });
        }
        hits.current = newHits;

        // The labels: the picked ones first, then the nearest ones, without overlapping.
        const placed: [number, number, number, number][] = [];
        const order = [...drawn].sort((a, b) => {
            const rank = (id: OrreryBodyId) => (id === selected ? 0 : id === hovered ? 1 : 2);
            return rank(a.id) - rank(b.id) || b.screen[2] - a.screen[2];
        });
        for (const { id, screen } of order) {
            if (!options.labels && id !== selected && id !== hovered) {
                continue;
            }
            const text = nameOf(id);
            const s = iconSize(id);
            const lx = screen[0] + s / 2 + 4;
            const ly = screen[1] + 4;
            const box: [number, number, number, number] = [
                lx - 2,
                ly - 12,
                lx + ctx.measureText(text).width + 2,
                ly + 3,
            ];
            if (id !== selected && placed.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) {
                continue;
            }
            placed.push(box);
            ctx.fillStyle =
                id === selected
                    ? "#ffffff"
                    : orreryGroup(id) === "planets" || id === "sun"
                      ? "rgba(255, 255, 255, 0.85)"
                      : "rgba(225, 215, 255, 0.72)";
            ctx.fillText(text, lx, ly);
        }

        // The scale bar when the distances are to scale.
        if (!compressed) {
            const length = scaleBarLengths.find(l => l * pixels >= 70) ?? scaleBarLengths[scaleBarLengths.length - 1];
            const barPx = length * pixels;
            const bx = width - 16 - barPx;
            const by = 26;
            ctx.strokeStyle = "rgba(200, 215, 255, 0.8)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(bx, by - 5);
            ctx.lineTo(bx, by);
            ctx.lineTo(bx + barPx, by);
            ctx.lineTo(bx + barPx, by - 5);
            ctx.stroke();
            ctx.fillStyle = "rgba(200, 215, 255, 0.9)";
            ctx.fillText(scaleText(length), bx + 4, by - 6);
        }
    }, [size, positions, ids, options, selected, hovered, iconsLoaded, nameOf, scaleText, time]);

    // The pointer: drag to turn and tilt, pinch to zoom, click to pick.
    const pointers = React.useRef(new Map<number, { x: number; y: number }>());
    const gesture = React.useRef<{
        x: number;
        y: number;
        rotation: number;
        tilt: number;
        extent: number;
        distance: number;
        moved: boolean;
    } | null>(null);

    const hitAt = (x: number, y: number) => {
        let best: Hit | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const hit of hits.current) {
            const d = Math.hypot(hit.x - x, hit.y - y);
            if (d <= hit.r && d < bestDistance) {
                best = hit;
                bestDistance = d;
            }
        }
        return best?.id ?? null;
    };

    const localPoint = (e: React.PointerEvent) => {
        const rect = e.currentTarget.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const startGesture = () => {
        const points = [...pointers.current.values()];
        const o = optionsRef.current;
        const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
        const y = points.reduce((sum, p) => sum + p.y, 0) / points.length;
        const distance = points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0;
        gesture.current = {
            x,
            y,
            rotation: o.rotation,
            tilt: o.tilt,
            extent: o.extent,
            distance,
            moved: gesture.current?.moved ?? false,
        };
    };

    const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, localPoint(e));
        if (pointers.current.size === 1) {
            gesture.current = null;
        }
        startGesture();
    };

    const changeHovered = (id: OrreryBodyId | null) => {
        if (id !== hovered) {
            setHovered(id);
            onHover?.(id);
        }
    };

    const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const point = localPoint(e);
        const g = gesture.current;
        if (!pointers.current.has(e.pointerId) || !g) {
            const id = hitAt(point.x, point.y);
            changeHovered(id);
            e.currentTarget.style.cursor = id ? "pointer" : "grab";
            return;
        }
        pointers.current.set(e.pointerId, point);
        const points = [...pointers.current.values()];
        if (points.length > 1 && g.distance > 0) {
            const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
            g.moved = true;
            onOptionsChange({
                extent: clamp(
                    (g.extent * g.distance) / Math.max(1, distance),
                    solarSystemLimits.extent.min,
                    solarSystemLimits.extent.max
                ),
            });
            return;
        }
        const dx = point.x - g.x;
        const dy = point.y - g.y;
        if (!g.moved && Math.hypot(dx, dy) < 4) {
            return;
        }
        g.moved = true;
        e.currentTarget.style.cursor = "grabbing";
        onOptionsChange({
            rotation: (((g.rotation + dx * 0.4) % 360) + 360) % 360,
            tilt: clamp(g.tilt + dy * 0.3, solarSystemLimits.tilt.min, solarSystemLimits.tilt.max),
        });
    };

    const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const g = gesture.current;
        pointers.current.delete(e.pointerId);
        if (pointers.current.size > 0) {
            startGesture();
            return;
        }
        gesture.current = null;
        e.currentTarget.style.cursor = "grab";
        if (g && !g.moved && e.type === "pointerup") {
            const point = localPoint(e);
            const id = hitAt(point.x, point.y);
            if (id) {
                onSelect(id);
            }
        }
    };

    // The wheel zooms; the listener is not passive so that the page does not scroll.
    React.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            const extent = optionsRef.current.extent * Math.exp(clamp(e.deltaY, -200, 200) * 0.0015);
            onOptionsChange({ extent: clamp(extent, solarSystemLimits.extent.min, solarSystemLimits.extent.max) });
        };
        canvas.addEventListener("wheel", onWheel, { passive: false });
        return () => canvas.removeEventListener("wheel", onWheel);
    }, [onOptionsChange]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        const o = optionsRef.current;
        const zoom = (factor: number) =>
            onOptionsChange({
                extent: clamp(o.extent * factor, solarSystemLimits.extent.min, solarSystemLimits.extent.max),
            });
        switch (e.key) {
            case "ArrowLeft":
                onOptionsChange({ rotation: (o.rotation + 355) % 360 });
                break;
            case "ArrowRight":
                onOptionsChange({ rotation: (o.rotation + 5) % 360 });
                break;
            case "ArrowUp":
                onOptionsChange({ tilt: clamp(o.tilt - 5, 0, 90) });
                break;
            case "ArrowDown":
                onOptionsChange({ tilt: clamp(o.tilt + 5, 0, 90) });
                break;
            case "+":
            case "=":
                zoom(1 / 1.25);
                break;
            case "-":
                zoom(1.25);
                break;
            default:
                return;
        }
        e.preventDefault();
    };

    return (
        <canvas
            ref={canvasRef}
            className={classNames(SolarSystemDiagram.name, className)}
            role="img"
            aria-label={label}
            tabIndex={0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={() => {
                if (pointers.current.size === 0) {
                    changeHovered(null);
                }
            }}
            onKeyDown={onKeyDown}
        />
    );
};

SolarSystemDiagram = styled(SolarSystemDiagram)`
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 10px;
    touch-action: none;
    cursor: grab;
    &:focus-visible {
        outline: 2px solid var(--ant-color-primary, #1677ff);
        outline-offset: 2px;
    }
`;

export type { DistanceScale, SolarSystemViewOptions };
export { SolarSystemDiagram, solarSystemLimits };
