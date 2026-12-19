import classNames from "classnames";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import versor from "versor";
import type { SkyFrame, SolarSystemObject } from "../Astronomy/Sky.ts";
import { loadMilkyWay, type SkyPoint } from "../Data/Catalog.ts";
import type { SkyObjectRef } from "../Map/SkyObjects.ts";
import {
    clamp,
    dragGlobe,
    type MapInsets,
    type MapProjection,
    makeProjection,
    type Rotation,
    type ViewState,
    viewLimits,
    wrap360,
} from "../Map/SkyProjection.ts";
import {
    type HitTarget,
    type MapLayers,
    type MapTexts,
    type MapTheme,
    pickObject,
    renderSky,
} from "../Map/SkyRenderer.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";
import { formatAngle, formatDeclination, formatRightAscension } from "../Utilities/Angles.ts";

/** The props for the {@link SkyMap} component. */
type SkyMapProps = {
    frame: SkyFrame;
    solarSystem: SolarSystemObject[];
    sunAltitude: number;
    view: ViewState;
    /** Changes the view; the update gets the current view, as the pointer moves faster than React renders. */
    onViewChange: (update: (view: ViewState) => ViewState) => void;
    layers: MapLayers;
    /** The colors of the map (not `theme`, which styled-components reserves). */
    mapTheme: MapTheme;
    selected: SkyObjectRef | null;
    onSelect: (ref: SkyObjectRef | null) => void;
    texts: MapTexts;
    /** Makes the map texts larger as the map is zoomed in. */
    scaleTextsWithZoom: boolean;
    /** Turns the globe slowly when nothing else moves it. */
    autoRotate: boolean;
    /** The space the controls cover at the top and the bottom. */
    insets: MapInsets;
} & BaseProps;

type Pointer = { x: number; y: number };

type Gesture = {
    start: Pointer;
    last: Pointer;
    startTime: number;
    moved: boolean;
    startView: ViewState;
    /** The sky point under the pointer at the start (globe dragging). */
    startSky: SkyPoint | null;
    /** The distance and the midpoint of two pointers at the start of a pinch. */
    pinch: { distance: number; mid: Pointer; view: ViewState } | null;
};

/** The conjugate of a unit quaternion, i.e. its inverse rotation. */
const conjugate = ([a, b, c, d]: [number, number, number, number]): [number, number, number, number] => [a, -b, -c, -d];

/**
 * The sky map: draws the sky on a canvas and turns, zooms and picks it with the mouse, a finger or the
 * keyboard. The view (direction, zoom, globe rotation) belongs to the parent.
 */
let SkyMap = ({
    className,
    frame,
    solarSystem,
    sunAltitude,
    view,
    onViewChange,
    layers,
    mapTheme,
    selected,
    onSelect,
    texts,
    scaleTextsWithZoom,
    autoRotate,
    insets,
}: SkyMapProps) => {
    const { t } = useTranslation();
    const containerRef = React.useRef<HTMLDivElement>(null);
    const canvasRef = React.useRef<HTMLCanvasElement>(null);
    const [size, setSize] = React.useState({ width: 0, height: 0 });
    const [milkyWay, setMilkyWay] = React.useState<SkyPoint[][][][] | null>(null);
    const [redraw, setRedraw] = React.useState(0);
    const [readout, setReadout] = React.useState<SkyPoint | null>(null);
    const [hovering, setHovering] = React.useState(false);
    const hitsRef = React.useRef<HitTarget[]>([]);
    const mapRef = React.useRef<MapProjection | null>(null);
    const pointers = React.useRef(new Map<number, Pointer>());
    const gesture = React.useRef<Gesture | null>(null);
    const inertia = React.useRef<{ delta: [number, number, number, number]; frame: number } | null>(null);
    const lastRotations = React.useRef<{ rotation: Rotation; time: number }[]>([]);

    // Measure the container; the canvas follows its size in device pixels.
    React.useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return;
        }
        const observer = new ResizeObserver(() => {
            setSize({ width: container.clientWidth, height: container.clientHeight });
        });
        observer.observe(container);
        setSize({ width: container.clientWidth, height: container.clientHeight });
        return () => observer.disconnect();
    }, []);

    // The Milky Way is the largest catalog: load it after the first drawing.
    React.useEffect(() => {
        let cancelled = false;
        void loadMilkyWay().then(data => {
            if (!cancelled) {
                setMilkyWay(data);
            }
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const requestDraw = React.useCallback(() => setRedraw(value => value + 1), []);

    // Draw whenever anything shown changes.
    // biome-ignore lint/correctness/useExhaustiveDependencies: redraw is a trigger to draw again (images loaded).
    React.useEffect(() => {
        const canvas = canvasRef.current;
        const { width, height } = size;
        if (!canvas || width === 0 || height === 0) {
            return;
        }
        const ratio = window.devicePixelRatio || 1;
        if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
        }
        const ctx = canvas.getContext("2d");
        if (!ctx) {
            return;
        }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        const map = makeProjection(view, frame, width, height, insets);
        mapRef.current = map;
        hitsRef.current = renderSky(ctx, {
            mode: view.mode,
            map,
            frame,
            width,
            height,
            layers,
            theme: mapTheme,
            solarSystem,
            sunAltitude,
            milkyWay,
            selected,
            texts,
            scaleTextsWithZoom,
            requestDraw,
        });
    }, [
        size,
        insets,
        view,
        frame,
        layers,
        mapTheme,
        solarSystem,
        sunAltitude,
        milkyWay,
        selected,
        texts,
        scaleTextsWithZoom,
        requestDraw,
        redraw,
    ]);

    // The slow turn of the globe and the inertia after a fling.
    React.useEffect(() => {
        if (view.mode !== "globe") {
            inertia.current = null;
            return;
        }
        let handle = 0;
        let last = performance.now();
        const step = (now: number) => {
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            const spin = inertia.current;
            if (spin && !gesture.current) {
                onViewChange(v => {
                    const q = versor.multiply(spin.delta, versor(v.globe.rotation));
                    return { ...v, globe: { ...v.globe, rotation: versor.rotation(q) as Rotation } };
                });
                // Slow the spin down: interpolate the step rotation toward no rotation.
                const decay = versor.interpolate(versor.rotation(spin.delta), [0, 0, 0]);
                spin.delta = versor(decay(Math.min(1, dt * 2.5)) as Rotation);
                spin.frame++;
                if (Math.abs(spin.delta[0]) > 0.999999 || spin.frame > 600) {
                    inertia.current = null;
                }
            } else if (autoRotate && !gesture.current) {
                onViewChange(v => ({
                    ...v,
                    globe: {
                        ...v.globe,
                        rotation: [v.globe.rotation[0] + dt * 4, v.globe.rotation[1], v.globe.rotation[2]],
                    },
                }));
            }
            handle = requestAnimationFrame(step);
        };
        handle = requestAnimationFrame(step);
        return () => cancelAnimationFrame(handle);
    }, [view.mode, autoRotate, onViewChange]);

    const localPoint = (event: React.PointerEvent | React.WheelEvent | PointerEvent): Pointer => {
        const rect = canvasRef.current?.getBoundingClientRect();
        return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
    };

    /** Zooms the view by a factor around a point of the map. */
    const zoomAt = React.useCallback(
        (factor: number, at: Pointer | null, base?: ViewState) => {
            onViewChange(current => {
                const v = base ?? current;
                switch (v.mode) {
                    case "dome":
                        return {
                            ...current,
                            dome: {
                                ...current.dome,
                                fov: clamp(v.dome.fov / factor, viewLimits.domeFov.min, viewLimits.domeFov.max),
                            },
                        };
                    case "chart": {
                        const zoom = clamp(v.chart.zoom * factor, viewLimits.chartZoom.min, viewLimits.chartZoom.max);
                        const k = zoom / v.chart.zoom;
                        let offset = v.chart.offset;
                        if (at && size.width > 0) {
                            const base = mapRef.current?.center ?? [size.width / 2, size.height / 2];
                            const cx = base[0] - v.chart.offset[0];
                            const cy = base[1] - v.chart.offset[1];
                            offset = [
                                (v.chart.offset[0] + cx - at.x) * k + at.x - cx,
                                (v.chart.offset[1] + cy - at.y) * k + at.y - cy,
                            ];
                        }
                        if (zoom <= 1) {
                            offset = [offset[0] * zoom * 0.5, offset[1] * zoom * 0.5];
                        }
                        return { ...current, chart: { ...current.chart, zoom, offset } };
                    }
                    case "globe":
                        return {
                            ...current,
                            globe: {
                                ...current.globe,
                                zoom: clamp(v.globe.zoom * factor, viewLimits.globeZoom.min, viewLimits.globeZoom.max),
                            },
                        };
                }
            });
        },
        [onViewChange, size]
    );

    const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        const p = localPoint(event);
        pointers.current.set(event.pointerId, p);
        inertia.current = null;
        lastRotations.current = [];
        if (pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            if (gesture.current) {
                gesture.current.moved = true;
                gesture.current.pinch = {
                    distance: Math.hypot(a.x - b.x, a.y - b.y),
                    mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
                    view,
                };
            }
            return;
        }
        const sky = (mapRef.current?.projection.invert?.([p.x, p.y]) as SkyPoint | null) ?? null;
        gesture.current = {
            start: p,
            last: p,
            startTime: performance.now(),
            moved: false,
            startView: view,
            startSky: sky && Number.isFinite(sky[0]) ? sky : null,
            pinch: null,
        };
    };

    const updateReadout = (p: Pointer) => {
        const map = mapRef.current;
        const sky = map?.projection.invert?.([p.x, p.y]) as SkyPoint | null | undefined;
        const inside =
            map && view.mode !== "dome" ? Math.hypot(p.x - map.center[0], p.y - map.center[1]) <= map.radius : true;
        setReadout(sky && inside && Number.isFinite(sky[0]) ? [wrap360(sky[0]), sky[1]] : null);
        setHovering(pickObject(hitsRef.current, p.x, p.y) !== null);
    };

    const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
        const p = localPoint(event);
        const g = gesture.current;
        if (!pointers.current.has(event.pointerId) || !g) {
            if (event.pointerType === "mouse") {
                updateReadout(p);
            }
            return;
        }
        pointers.current.set(event.pointerId, p);

        // Two fingers: pinch to zoom around their midpoint.
        if (pointers.current.size >= 2 && g.pinch) {
            const [a, b] = [...pointers.current.values()];
            const distance = Math.hypot(a.x - b.x, a.y - b.y);
            if (g.pinch.distance > 0) {
                zoomAt(distance / g.pinch.distance, g.pinch.mid, g.pinch.view);
            }
            return;
        }

        if (!g.moved && Math.hypot(p.x - g.start.x, p.y - g.start.y) < 4) {
            return;
        }
        g.moved = true;
        const map = mapRef.current;
        const dx = p.x - g.last.x;
        const dy = p.y - g.last.y;
        const last = g.last;
        g.last = p;

        switch (view.mode) {
            case "dome": {
                const perPixel = 1 / Math.max(0.01, map?.pixelsPerDegree ?? 5);
                onViewChange(v => ({
                    ...v,
                    dome: {
                        ...v.dome,
                        azimuth: wrap360(v.dome.azimuth - dx * perPixel),
                        altitude: clamp(
                            v.dome.altitude + dy * perPixel,
                            viewLimits.domeAltitude.min,
                            viewLimits.domeAltitude.max
                        ),
                    },
                }));
                break;
            }
            case "chart": {
                const c = map?.center ?? [0, 0];
                if (event.shiftKey || event.ctrlKey || event.button === 2) {
                    onViewChange(v => ({
                        ...v,
                        chart: { ...v.chart, offset: [v.chart.offset[0] + dx, v.chart.offset[1] + dy] },
                    }));
                } else {
                    const a0 = Math.atan2(last.y - c[1], last.x - c[0]);
                    const a1 = Math.atan2(p.y - c[1], p.x - c[0]);
                    let delta = ((a1 - a0) * 180) / Math.PI;
                    if (delta > 180) {
                        delta -= 360;
                    } else if (delta < -180) {
                        delta += 360;
                    }
                    onViewChange(v => ({ ...v, chart: { ...v.chart, rotation: v.chart.rotation - delta } }));
                }
                break;
            }
            case "globe": {
                if (!map) {
                    break;
                }
                const rotation =
                    g.startSky !== null
                        ? dragGlobe(g.startView.globe.rotation, g.startSky, [p.x, p.y], map.projection)
                        : null;
                if (rotation) {
                    lastRotations.current.push({ rotation, time: performance.now() });
                    if (lastRotations.current.length > 5) {
                        lastRotations.current.shift();
                    }
                    onViewChange(v => ({ ...v, globe: { ...v.globe, rotation } }));
                } else {
                    // Off the globe: turn it like a trackball by the pointer movement.
                    const k = 0.4 / Math.max(0.2, view.globe.zoom);
                    onViewChange(v => {
                        const q = versor.multiply(versor([dx * k, -dy * k, 0]), versor(v.globe.rotation));
                        return { ...v, globe: { ...v.globe, rotation: versor.rotation(q) as Rotation } };
                    });
                    g.startSky = null;
                }
                break;
            }
        }
    };

    const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
        const g = gesture.current;
        pointers.current.delete(event.pointerId);
        if (pointers.current.size > 0) {
            // A finger of a pinch lifted: continue dragging with the other one from here.
            if (g) {
                const [rest] = [...pointers.current.values()];
                g.pinch = null;
                g.last = rest;
                g.start = rest;
                g.startView = view;
                g.startSky = null;
            }
            return;
        }
        gesture.current = null;
        if (!g) {
            return;
        }
        if (!g.moved) {
            const p = localPoint(event);
            onSelect(pickObject(hitsRef.current, p.x, p.y, event.pointerType === "touch" ? 16 : 8));
            return;
        }
        // A fling of the globe keeps it turning for a while.
        const samples = lastRotations.current;
        if (view.mode === "globe" && samples.length >= 2) {
            const a = samples[0];
            const b = samples[samples.length - 1];
            const dt = (b.time - a.time) / 1000;
            if (dt > 0 && performance.now() - b.time < 80) {
                const qa = versor(a.rotation);
                const qb = versor(b.rotation);
                const total = versor.multiply(qb, conjugate(qa));
                // The rotation of one frame (1/60 s).
                const perFrame = versor.interpolate([0, 0, 0], versor.rotation(total))(Math.min(1, 1 / 60 / dt));
                inertia.current = { delta: versor(perFrame as Rotation), frame: 0 };
            }
        }
    };

    const onWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
        zoomAt(Math.exp(-event.deltaY * 0.0015), localPoint(event));
    };

    const onKeyDown = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
        const step = event.shiftKey ? 15 : 5;
        const move = (dx: number, dy: number) => {
            onViewChange(v => {
                switch (v.mode) {
                    case "dome":
                        return {
                            ...v,
                            dome: {
                                ...v.dome,
                                azimuth: wrap360(v.dome.azimuth + dx),
                                altitude: clamp(
                                    v.dome.altitude + dy,
                                    viewLimits.domeAltitude.min,
                                    viewLimits.domeAltitude.max
                                ),
                            },
                        };
                    case "chart":
                        return { ...v, chart: { ...v.chart, rotation: v.chart.rotation + dx } };
                    case "globe": {
                        const q = versor.multiply(versor([-dx, dy, 0]), versor(v.globe.rotation));
                        return { ...v, globe: { ...v.globe, rotation: versor.rotation(q) as Rotation } };
                    }
                }
            });
        };
        switch (event.key) {
            case "ArrowLeft":
                move(-step, 0);
                break;
            case "ArrowRight":
                move(step, 0);
                break;
            case "ArrowUp":
                move(0, step);
                break;
            case "ArrowDown":
                move(0, -step);
                break;
            case "+":
            case "=":
                zoomAt(1.25, null);
                break;
            case "-":
                zoomAt(0.8, null);
                break;
            case "Escape":
                onSelect(null);
                break;
            default:
                return;
        }
        event.preventDefault();
    };

    const horizontal = readout ? frame.toHorizontal(readout) : null;

    return (
        <div className={classNames(SkyMap.name, className)} ref={containerRef}>
            <canvas
                ref={canvasRef}
                className={classNames("SkyMap-canvas", { "SkyMap-canvas-hover": hovering })}
                role="img"
                aria-label={t("view.map")}
                tabIndex={0}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onPointerLeave={() => setReadout(null)}
                onWheel={onWheel}
                onKeyDown={onKeyDown}
                onContextMenu={event => event.preventDefault()}
            />
            {readout && horizontal && (
                <div className="SkyMap-readout" aria-label={t("view.pointer")}>
                    <span>Az {formatAngle(horizontal.azimuth)}</span>
                    <span>Alt {formatAngle(horizontal.altitude, true)}</span>
                    <span>RA {formatRightAscension(readout[0])}</span>
                    <span>Dec {formatDeclination(readout[1])}</span>
                </div>
            )}
        </div>
    );
};

SkyMap = styled(SkyMap)`
    position: absolute;
    inset: 0;
    overflow: hidden;
    .SkyMap-canvas {
        width: 100%;
        height: 100%;
        display: block;
        touch-action: none;
        cursor: grab;
        outline: none;
        &:active {
            cursor: grabbing;
        }
    }
    .SkyMap-canvas-hover {
        cursor: pointer;
    }
    .SkyMap-readout {
        position: absolute;
        left: 12px;
        bottom: 96px;
        display: flex;
        gap: 12px;
        padding: 4px 10px;
        border-radius: 8px;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        color: rgba(220, 230, 250, 0.9);
        background: rgba(10, 16, 32, 0.55);
        backdrop-filter: blur(6px);
        pointer-events: none;
    }
`;

export { SkyMap };
