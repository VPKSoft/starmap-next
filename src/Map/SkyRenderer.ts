/**
 * Draws the sky map on a 2D canvas with d3-geo paths: the Milky Way, the grids, the constellations, the
 * deep-sky objects, the stars, the solar system objects, the ground and the labels. Returns the positions of the
 * drawn objects for picking them with the pointer.
 */
import {
    type GeoPermissibleObjects,
    type GeoProjection,
    geoCircle,
    geoGraticule,
    geoInterpolate,
    geoPath,
} from "d3-geo";
import { getEclipticLine, type SkyFrame, type SolarSystemObject, toVector } from "../Astronomy/Sky.ts";
import {
    constellationBoundaries,
    constellationCatalog,
    constellationFigures,
    type DeepSkyGroup,
    deepSkyCatalog,
    deepSkyGroup,
    type SkyPoint,
    starCatalog,
} from "../Data/Catalog.ts";
import { getObjectIconImage } from "./ObjectIcons.ts";
import { type SkyObjectRef, sameObject } from "./SkyObjects.ts";
import type { MapProjection, ViewMode } from "./SkyProjection.ts";

/** The layers and options of the map. */
type MapLayers = {
    milkyWay: boolean;
    constellationLines: boolean;
    constellationBoundaries: boolean;
    constellationNames: boolean;
    starNames: boolean;
    deepSky: boolean;
    planets: boolean;
    smallBodies: boolean;
    equatorialGrid: boolean;
    horizontalGrid: boolean;
    ecliptic: boolean;
    ground: boolean;
    daylight: boolean;
    starColors: boolean;
    /** The faintest stars shown at the widest view; zooming in shows fainter stars. */
    magnitudeLimit: number;
};

const defaultLayers: MapLayers = {
    milkyWay: true,
    constellationLines: true,
    constellationBoundaries: false,
    constellationNames: true,
    starNames: true,
    deepSky: true,
    planets: true,
    smallBodies: false,
    equatorialGrid: false,
    horizontalGrid: false,
    ecliptic: true,
    ground: true,
    daylight: true,
    starColors: true,
    magnitudeLimit: 5.5,
};

/** The color scheme: dark (night sky), light (printable chart) or red (night vision). */
type MapTheme = "dark" | "light" | "red";

type Palette = {
    space: string;
    sky: Record<"night" | "astronomical" | "nautical" | "civil" | "day", [string, string]>;
    star: string;
    milkyWay: string;
    lines: string;
    linesSelected: string;
    bounds: string;
    boundsSelected: string;
    grid: string;
    horizontalGrid: string;
    ecliptic: string;
    ground: [string, string];
    horizon: string;
    cardinal: string;
    label: string;
    constellationLabel: string;
    planetLabel: string;
    selection: string;
    globeGlass: [string, string];
    outside: string;
    dso: Record<DeepSkyGroup, string>;
    colorStars: boolean;
};

const palettes: Record<MapTheme, Palette> = {
    dark: {
        space: "#03050c",
        sky: {
            night: ["#060b1c", "#0b1733"],
            astronomical: ["#08102a", "#13224a"],
            nautical: ["#0e1c45", "#26407a"],
            civil: ["#1f3b78", "#5876b0"],
            day: ["#2f63b8", "#8fb7ea"],
        },
        star: "#ffffff",
        milkyWay: "rgba(170, 190, 255, 0.05)",
        lines: "rgba(110, 150, 220, 0.55)",
        linesSelected: "rgba(160, 200, 255, 0.95)",
        bounds: "rgba(120, 130, 170, 0.35)",
        boundsSelected: "rgba(255, 200, 120, 0.8)",
        grid: "rgba(90, 130, 200, 0.22)",
        horizontalGrid: "rgba(120, 200, 140, 0.22)",
        ecliptic: "rgba(230, 190, 80, 0.5)",
        ground: ["rgba(14, 28, 18, 0.97)", "rgba(6, 12, 8, 0.99)"],
        horizon: "rgba(140, 200, 140, 0.7)",
        cardinal: "#ffcf70",
        label: "rgba(215, 225, 245, 0.85)",
        constellationLabel: "rgba(140, 170, 230, 0.75)",
        planetLabel: "#ffe9a8",
        selection: "#ff9f43",
        globeGlass: ["rgba(60, 100, 180, 0.10)", "rgba(20, 40, 90, 0.45)"],
        outside: "#03050c",
        dso: {
            galaxy: "#ff8a8a",
            openCluster: "#ffd866",
            globularCluster: "#ffb35c",
            nebula: "#7ee0a1",
            planetaryNebula: "#7fd7ff",
            supernovaRemnant: "#c9a0ff",
        },
        colorStars: true,
    },
    light: {
        space: "#e9eef6",
        sky: {
            night: ["#ffffff", "#f3f6fb"],
            astronomical: ["#ffffff", "#f3f6fb"],
            nautical: ["#ffffff", "#f3f6fb"],
            civil: ["#ffffff", "#f3f6fb"],
            day: ["#ffffff", "#f3f6fb"],
        },
        star: "#0d1220",
        milkyWay: "rgba(60, 90, 160, 0.05)",
        lines: "rgba(40, 90, 170, 0.65)",
        linesSelected: "rgba(20, 60, 160, 1)",
        bounds: "rgba(110, 125, 150, 0.45)",
        boundsSelected: "rgba(200, 110, 0, 0.9)",
        grid: "rgba(70, 100, 160, 0.2)",
        horizontalGrid: "rgba(40, 140, 70, 0.25)",
        ecliptic: "rgba(190, 130, 0, 0.6)",
        ground: ["rgba(214, 228, 210, 0.97)", "rgba(196, 214, 190, 0.99)"],
        horizon: "rgba(40, 110, 50, 0.8)",
        cardinal: "#b34700",
        label: "rgba(20, 30, 55, 0.9)",
        constellationLabel: "rgba(40, 80, 150, 0.8)",
        planetLabel: "#8a4b00",
        selection: "#e8590c",
        globeGlass: ["rgba(255, 255, 255, 0.6)", "rgba(190, 205, 230, 0.8)"],
        outside: "#e9eef6",
        dso: {
            galaxy: "#c0392b",
            openCluster: "#b7950b",
            globularCluster: "#ca6f1e",
            nebula: "#1e8449",
            planetaryNebula: "#2471a3",
            supernovaRemnant: "#7d3c98",
        },
        colorStars: false,
    },
    red: {
        space: "#000000",
        sky: {
            night: ["#080000", "#140202"],
            astronomical: ["#0c0101", "#1a0303"],
            nautical: ["#120202", "#260505"],
            civil: ["#1a0303", "#360808"],
            day: ["#260505", "#4a0c0c"],
        },
        star: "#ff5a4a",
        milkyWay: "rgba(255, 60, 40, 0.035)",
        lines: "rgba(200, 50, 40, 0.5)",
        linesSelected: "rgba(255, 90, 70, 0.95)",
        bounds: "rgba(150, 40, 30, 0.35)",
        boundsSelected: "rgba(255, 110, 80, 0.8)",
        grid: "rgba(160, 40, 30, 0.25)",
        horizontalGrid: "rgba(160, 40, 30, 0.25)",
        ecliptic: "rgba(220, 70, 40, 0.5)",
        ground: ["rgba(18, 2, 2, 0.97)", "rgba(8, 0, 0, 0.99)"],
        horizon: "rgba(220, 60, 40, 0.7)",
        cardinal: "#ff6a50",
        label: "rgba(255, 110, 90, 0.85)",
        constellationLabel: "rgba(210, 70, 55, 0.75)",
        planetLabel: "#ff8a70",
        selection: "#ff3b2f",
        globeGlass: ["rgba(80, 10, 10, 0.12)", "rgba(40, 4, 4, 0.45)"],
        outside: "#000000",
        dso: {
            galaxy: "#ff6a55",
            openCluster: "#ff6a55",
            globularCluster: "#ff6a55",
            nebula: "#ff6a55",
            planetaryNebula: "#ff6a55",
            supernovaRemnant: "#ff6a55",
        },
        colorStars: false,
    },
};

/** An object drawn on the map, for picking it with the pointer. */
type HitTarget = { ref: SkyObjectRef; x: number; y: number; radius: number; priority: number };

/** The texts the map draws, in the UI language. */
type MapTexts = {
    /** The cardinal and intercardinal points from the north clockwise (8 items). */
    cardinals: string[];
    solarSystemName: (id: SolarSystemObject["id"]) => string;
    constellationName: (id: string) => string;
    deepSkyName: (id: string) => string;
};

/** Everything the renderer needs for one frame. */
type RenderInput = {
    mode: ViewMode;
    map: MapProjection;
    frame: SkyFrame;
    width: number;
    height: number;
    layers: MapLayers;
    theme: MapTheme;
    solarSystem: SolarSystemObject[];
    sunAltitude: number;
    milkyWay: SkyPoint[][][][] | null;
    selected: SkyObjectRef | null;
    texts: MapTexts;
    /** Makes the texts larger as the map is zoomed in from the default view. */
    scaleTextsWithZoom?: boolean;
    /** Called when an icon image has loaded and the map should be drawn again. */
    requestDraw: () => void;
};

const radians = Math.PI / 180;

// Data prepared once: the star vectors for the visibility test and the GeoJSON of the line layers.
const starVectors = new Float64Array(starCatalog.length * 3);
for (const [i, s] of starCatalog.entries()) {
    const [x, y, z] = toVector([s.ra, s.dec]);
    starVectors[i * 3] = x;
    starVectors[i * 3 + 1] = y;
    starVectors[i * 3 + 2] = z;
}

const figureGeometry = new Map(
    Object.entries(constellationFigures).map(([id, lines]) => [
        id,
        { type: "MultiLineString", coordinates: lines } as GeoPermissibleObjects,
    ])
);
const allFigures: GeoPermissibleObjects = {
    type: "MultiLineString",
    coordinates: Object.values(constellationFigures).flat(),
};
const boundaryGeometry = new Map(
    Object.entries(constellationBoundaries).map(([id, rings]) => [
        id,
        { type: "MultiLineString", coordinates: rings.map(r => [...r, r[0]]) } as GeoPermissibleObjects,
    ])
);
const allBoundaries: GeoPermissibleObjects = {
    type: "MultiLineString",
    coordinates: Object.values(constellationBoundaries).flatMap(rings => rings.map(r => [...r, r[0]])),
};
const equatorialGraticule = geoGraticule().step([15, 10]).precision(2)();
const ecliptic: GeoPermissibleObjects = { type: "LineString", coordinates: getEclipticLine() };

/** Converts a B−V color index to a star color (Ballesteros' temperature and a black-body approximation). */
const starColor = (bv: number) => {
    const b = Math.max(-0.4, Math.min(2, bv));
    const t = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
    // Tanner Helland's black-body RGB approximation, softened toward white.
    const k = t / 100;
    const r = k <= 66 ? 255 : 329.7 * (k - 60) ** -0.1332;
    const g = k <= 66 ? 99.47 * Math.log(k) - 161.12 : 288.12 * (k - 60) ** -0.0755;
    const bl = k >= 66 ? 255 : k <= 19 ? 0 : 138.52 * Math.log(k - 10) - 305.04;
    const soft = (c: number) => Math.round(Math.max(0, Math.min(255, c)) * 0.55 + 255 * 0.45);
    return `rgb(${soft(r)}, ${soft(g)}, ${soft(bl)})`;
};

const starColors = new Map<number, string>();
const getStarColor = (bv: number) => {
    const key = Math.round(bv * 20);
    let color = starColors.get(key);
    if (!color) {
        color = starColor(key / 20);
        starColors.set(key, color);
    }
    return color;
};

/** Simple label placement: a label is drawn only where no earlier label is. */
class LabelLayer {
    private readonly boxes: [number, number, number, number][] = [];

    constructor(private readonly ctx: CanvasRenderingContext2D) {}

    /** Reserves a box (e.g. under a symbol) so labels avoid it. */
    reserve(x: number, y: number, w: number, h: number) {
        this.boxes.push([x, y, x + w, y + h]);
    }

    /** Draws the text beside a symbol of the radius: on the right, left, above or below, wherever there is room. */
    drawBeside(text: string, x: number, y: number, r: number, font: string, color: string) {
        const gap = r + 3;
        const size = Number.parseFloat(font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? "12");
        return (
            this.draw(text, x + gap, y, font, color) ||
            this.draw(text, x - gap, y, font, color, "right") ||
            this.draw(text, x, y - gap - size / 2, font, color, "center") ||
            this.draw(text, x, y + gap + size / 2, font, color, "center")
        );
    }

    /** Draws the text with its left edge at x and the middle at y if the place is free. */
    draw(text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left") {
        const ctx = this.ctx;
        ctx.font = font;
        const w = ctx.measureText(text).width;
        const h = Number.parseFloat(font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? "12");
        const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
        const box: [number, number, number, number] = [left - 2, y - h / 2 - 1, left + w + 2, y + h / 2 + 1];
        for (const b of this.boxes) {
            if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) {
                return false;
            }
        }
        this.boxes.push(box);
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = "middle";
        ctx.fillText(text, x, y);
        return true;
    }
}

/** Gets the condition of the sky for its colors. */
const skyCondition = (sunAltitude: number): keyof Palette["sky"] => {
    if (sunAltitude > -0.833) {
        return "day";
    }
    if (sunAltitude > -6) {
        return "civil";
    }
    if (sunAltitude > -12) {
        return "nautical";
    }
    if (sunAltitude > -18) {
        return "astronomical";
    }
    return "night";
};

/** How much the daylight hides the stars: 0 at night, 1 in full daylight. */
const daylightFactor = (sunAltitude: number) => Math.max(0, Math.min(1, (sunAltitude + 10) / 14));

/** A visibility test of a projection: the points within the clip angle around the projection center. */
const makeVisibility = (projection: GeoProjection, center: [number, number]) => {
    const c = projection.invert?.(center);
    const v = c ? toVector(c as SkyPoint) : [1, 0, 0];
    const limit = Math.cos((projection.clipAngle() ?? 180) * radians);
    return {
        vector: v,
        dot: (x: number, y: number, z: number) => x * v[0] + y * v[1] + z * v[2],
        limit,
    };
};

/** Draws a deep-sky object symbol. */
const drawDeepSkySymbol = (ctx: CanvasRenderingContext2D, group: DeepSkyGroup, x: number, y: number, r: number) => {
    ctx.beginPath();
    switch (group) {
        case "galaxy":
            ctx.ellipse(x, y, r, r * 0.5, -0.5, 0, Math.PI * 2);
            ctx.stroke();
            break;
        case "openCluster":
            ctx.setLineDash([2, 2]);
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            break;
        case "globularCluster":
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.moveTo(x - r, y);
            ctx.lineTo(x + r, y);
            ctx.moveTo(x, y - r);
            ctx.lineTo(x, y + r);
            ctx.stroke();
            break;
        case "planetaryNebula":
            ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
            ctx.moveTo(x - r, y);
            ctx.lineTo(x - r * 0.6, y);
            ctx.moveTo(x + r * 0.6, y);
            ctx.lineTo(x + r, y);
            ctx.moveTo(x, y - r);
            ctx.lineTo(x, y - r * 0.6);
            ctx.moveTo(x, y + r * 0.6);
            ctx.lineTo(x, y + r);
            ctx.stroke();
            break;
        case "supernovaRemnant":
            ctx.setLineDash([3, 2]);
            ctx.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
            ctx.stroke();
            ctx.setLineDash([]);
            break;
        default:
            ctx.roundRect(x - r, y - r * 0.8, r * 2, r * 1.6, r * 0.4);
            ctx.stroke();
            break;
    }
};

/** Draws the Moon with its phase: the lit side turned toward the Sun on the map. */
const drawMoon = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    illumination: number,
    toSunAngle: number,
    image: HTMLImageElement | null,
    theme: MapTheme
) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(toSunAngle);
    const draw = (alpha: number) => {
        ctx.globalAlpha = alpha;
        if (image && theme !== "red") {
            ctx.drawImage(image, -r * (32 / 22), -r * (32 / 22), r * (64 / 22), r * (64 / 22));
        } else {
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fillStyle = theme === "red" ? "#ff6a55" : "#e9e9e2";
            ctx.fill();
        }
    };
    // The night side faintly lit by the earthshine.
    draw(theme === "light" ? 0.35 : 0.22);
    // The lit part: the half toward the Sun and the terminator ellipse.
    const k = Math.max(0, Math.min(1, illumination));
    const rx = r * (1 - 2 * k);
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.ellipse(0, 0, Math.abs(rx), r, 0, Math.PI / 2, -Math.PI / 2, rx > 0);
    ctx.closePath();
    ctx.clip();
    draw(1);
    ctx.restore();
    ctx.globalAlpha = 1;
};

/** Draws the reticle of the selected object. */
const drawSelection = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
    const R = Math.max(10, r + 6);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
        ctx.moveTo(x + Math.cos(a) * (R + 2), y + Math.sin(a) * (R + 2));
        ctx.lineTo(x + Math.cos(a) * (R + 8), y + Math.sin(a) * (R + 8));
    }
    ctx.stroke();
    ctx.restore();
};

/** Draws an Earth in the middle of the globe view. */
const drawEarth = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, theme: MapTheme) => {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    if (theme === "red") {
        g.addColorStop(0, "#ff7a66");
        g.addColorStop(1, "#4a0606");
    } else {
        g.addColorStop(0, "#9fd3ff");
        g.addColorStop(0.6, "#2f6fd0");
        g.addColorStop(1, "#0b2457");
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    if (theme !== "red") {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = "rgba(90, 170, 90, 0.8)";
        ctx.beginPath();
        ctx.ellipse(x - r * 0.3, y - r * 0.1, r * 0.35, r * 0.5, 0.4, 0, Math.PI * 2);
        ctx.ellipse(x + r * 0.4, y + r * 0.3, r * 0.3, r * 0.22, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
};

/** The largest growth of the texts when they scale with the zoom. */
const maxTextScale = 2;

/** Draws one frame of the map and returns the objects drawn, for picking. */
const renderSky = (ctx: CanvasRenderingContext2D, input: RenderInput): HitTarget[] => {
    const {
        mode,
        map,
        frame,
        width,
        height,
        layers,
        theme,
        solarSystem,
        sunAltitude,
        selected,
        texts,
        scaleTextsWithZoom = false,
    } = input;
    const palette = palettes[theme];
    const { projection, back, center, radius, pixelsPerDegree } = map;
    const hits: HitTarget[] = [];
    const path = geoPath(projection, ctx);
    const visibility = makeVisibility(projection, center);
    const zenith = toVector(frame.zenith);
    const isGlobe = mode === "globe";
    const hideBelowHorizon = layers.ground && !isGlobe;
    const condition = layers.daylight ? skyCondition(sunAltitude) : "night";
    const daylight = layers.daylight && !isGlobe ? daylightFactor(sunAltitude) : 0;
    const labels = new LabelLayer(ctx);
    const zoomFactor = Math.max(0.75, Math.min(2.6, Math.sqrt(pixelsPerDegree / 4)));
    const magnitudeLimit = Math.min(
        6.5,
        layers.magnitudeLimit + Math.max(0, Math.log2(pixelsPerDegree / 5)) * 0.9 - daylight * 4
    );
    // The texts grow more slowly than the map, so the zoomed-in labels stay readable without crowding it.
    const textScale = scaleTextsWithZoom ? Math.max(1, Math.min(maxTextScale, Math.sqrt(map.magnification))) : 1;
    const font = (size: number, weight = 400) => `${weight} ${size * textScale}px Inter, system-ui, sans-serif`;

    // The background: the sky colored by the Sun's altitude, or the space around the globe.
    ctx.fillStyle = palette.space;
    ctx.fillRect(0, 0, width, height);
    const [skyTop, skyBottom] = palette.sky[condition];
    if (mode === "dome") {
        const g = ctx.createLinearGradient(0, 0, 0, height);
        g.addColorStop(0, skyTop);
        g.addColorStop(1, skyBottom);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
    } else {
        const g = ctx.createRadialGradient(center[0], center[1], 0, center[0], center[1], radius);
        g.addColorStop(0, isGlobe ? palette.globeGlass[0] : skyTop);
        g.addColorStop(1, isGlobe ? palette.globeGlass[1] : skyBottom);
        ctx.beginPath();
        ctx.arc(center[0], center[1], radius, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
    }

    // The far side of the globe shows faintly through it.
    if (isGlobe && back) {
        const backPath = geoPath(back, ctx);
        ctx.save();
        ctx.globalAlpha = 0.28;
        if (layers.constellationLines) {
            ctx.strokeStyle = palette.lines;
            ctx.lineWidth = 1;
            ctx.beginPath();
            backPath(allFigures);
            ctx.stroke();
        }
        ctx.strokeStyle = palette.horizon;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        backPath(geoCircle().center(frame.zenith).radius(90)());
        ctx.stroke();
        ctx.setLineDash([]);
        const backVisibility = makeVisibility(back, center);
        ctx.fillStyle = palette.star;
        for (const [i, s] of starCatalog.entries()) {
            if (s.mag > 3.5) {
                break;
            }
            const d = backVisibility.dot(starVectors[i * 3], starVectors[i * 3 + 1], starVectors[i * 3 + 2]);
            if (d < backVisibility.limit) {
                continue;
            }
            const p = back([s.ra, s.dec]);
            if (p) {
                ctx.beginPath();
                ctx.arc(p[0], p[1], Math.max(0.6, (4 - s.mag) * 0.5), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
        drawEarth(ctx, center[0], center[1], Math.max(8, radius * 0.08), theme);
        // The near side as a glassy surface over the far side.
        const glass = ctx.createRadialGradient(
            center[0] - radius * 0.3,
            center[1] - radius * 0.35,
            radius * 0.05,
            center[0],
            center[1],
            radius
        );
        glass.addColorStop(0, "rgba(255, 255, 255, 0.07)");
        glass.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.beginPath();
        ctx.arc(center[0], center[1], radius, 0, Math.PI * 2);
        ctx.fillStyle = glass;
        ctx.fill();
    }

    // The Milky Way: the brightness levels on top of each other.
    if (layers.milkyWay && input.milkyWay) {
        ctx.fillStyle = palette.milkyWay;
        for (const level of input.milkyWay) {
            ctx.beginPath();
            path({ type: "MultiPolygon", coordinates: level } as GeoPermissibleObjects);
            ctx.fill();
        }
    }

    // The grids and the ecliptic.
    ctx.lineWidth = 1;
    if (layers.equatorialGrid) {
        ctx.strokeStyle = palette.grid;
        ctx.beginPath();
        path(equatorialGraticule);
        ctx.stroke();
    }
    if (layers.horizontalGrid) {
        const lines: SkyPoint[][] = [];
        for (let az = 0; az < 360; az += 30) {
            const line: SkyPoint[] = [];
            for (let alt = -90; alt <= 90; alt += 5) {
                line.push(frame.toSky({ azimuth: az, altitude: alt }));
            }
            lines.push(line);
        }
        for (let alt = -60; alt <= 80; alt += 15) {
            const line: SkyPoint[] = [];
            for (let az = 0; az <= 360; az += 5) {
                line.push(frame.toSky({ azimuth: az, altitude: alt }));
            }
            lines.push(line);
        }
        ctx.strokeStyle = palette.horizontalGrid;
        ctx.beginPath();
        path({ type: "MultiLineString", coordinates: lines } as GeoPermissibleObjects);
        ctx.stroke();
    }
    if (layers.ecliptic) {
        ctx.strokeStyle = palette.ecliptic;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        path(ecliptic);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // The constellations.
    const selectedConstellation = selected?.type === "constellation" ? selected.id : null;
    if (layers.constellationBoundaries) {
        ctx.strokeStyle = palette.bounds;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        path(allBoundaries);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    if (selectedConstellation) {
        const geometry = boundaryGeometry.get(selectedConstellation);
        if (geometry) {
            ctx.strokeStyle = palette.boundsSelected;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            path(geometry);
            ctx.stroke();
            ctx.lineWidth = 1;
        }
    }
    if (layers.constellationLines) {
        ctx.strokeStyle = palette.lines;
        ctx.lineWidth = Math.min(1.6, 0.8 * zoomFactor);
        ctx.beginPath();
        path(allFigures);
        ctx.stroke();
        if (selectedConstellation) {
            const geometry = figureGeometry.get(selectedConstellation);
            if (geometry) {
                ctx.strokeStyle = palette.linesSelected;
                ctx.lineWidth = 2;
                ctx.beginPath();
                path(geometry);
                ctx.stroke();
            }
        }
        ctx.lineWidth = 1;
    }

    const visible = (point: SkyPoint) => {
        const [x, y, z] = toVector(point);
        if (visibility.dot(x, y, z) < visibility.limit) {
            return false;
        }
        return !(hideBelowHorizon && x * zenith[0] + y * zenith[1] + z * zenith[2] < -0.002);
    };

    // The deep-sky objects.
    if (layers.deepSky) {
        ctx.lineWidth = 1.2;
        for (const d of deepSkyCatalog) {
            if (!visible(d.pos) || (d.mag !== null && d.mag > magnitudeLimit + 4)) {
                continue;
            }
            const p = projection(d.pos);
            if (!p) {
                continue;
            }
            const group = deepSkyGroup(d.type);
            const r = Math.max(4, Math.min(60, ((d.size ?? 5) / 60) * pixelsPerDegree * 0.5));
            ctx.strokeStyle = palette.dso[group];
            ctx.globalAlpha = 0.85 * (1 - daylight * 0.8);
            drawDeepSkySymbol(ctx, group, p[0], p[1], r);
            ctx.globalAlpha = 1;
            hits.push({ ref: { type: "dso", id: d.id }, x: p[0], y: p[1], radius: r, priority: 1 });
            if (r < 12) {
                labels.reserve(p[0] - r, p[1] - r, r * 2, r * 2);
            }
        }
    }

    // The stars, brightest first, so the drawing stops at the magnitude limit.
    const useColors = layers.starColors && palette.colorStars;
    const starAlpha = 1 - daylight * 0.75;
    const starHits: { i: number; x: number; y: number; r: number }[] = [];
    for (const [i, s] of starCatalog.entries()) {
        if (s.mag > magnitudeLimit) {
            break;
        }
        const x = starVectors[i * 3];
        const y = starVectors[i * 3 + 1];
        const z = starVectors[i * 3 + 2];
        if (visibility.dot(x, y, z) < visibility.limit) {
            continue;
        }
        if (hideBelowHorizon && x * zenith[0] + y * zenith[1] + z * zenith[2] < -0.002) {
            continue;
        }
        const p = projection([s.ra, s.dec]);
        if (!p || p[0] < -10 || p[1] < -10 || p[0] > width + 10 || p[1] > height + 10) {
            continue;
        }
        const r = Math.max(0.55, (magnitudeLimit + 1.2 - s.mag) * 0.42 * zoomFactor);
        ctx.globalAlpha = starAlpha * Math.min(1, 0.35 + (magnitudeLimit - s.mag) * 0.4);
        ctx.fillStyle = useColors ? getStarColor(s.bv) : palette.star;
        ctx.beginPath();
        ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
        ctx.fill();
        if (s.mag < 1.5 && theme === "dark") {
            // A soft glow around the brightest stars.
            const g = ctx.createRadialGradient(p[0], p[1], r, p[0], p[1], r * 3);
            g.addColorStop(0, "rgba(255, 255, 255, 0.25)");
            g.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p[0], p[1], r * 3, 0, Math.PI * 2);
            ctx.fill();
        }
        starHits.push({ i, x: p[0], y: p[1], r });
        hits.push({ ref: { type: "star", hip: s.hip }, x: p[0], y: p[1], radius: r, priority: 2 });
    }
    ctx.globalAlpha = 1;
    // Only the bright stars keep the labels off; the faint ones would leave no room for any label.
    for (const h of starHits) {
        if (starCatalog[h.i].mag < 2.5) {
            labels.reserve(h.x - h.r, h.y - h.r, h.r * 2, h.r * 2);
        }
    }

    // The solar system objects, the farthest first so the Moon and the Sun are on top.
    const sun = solarSystem.find(o => o.id === "sun");
    const drawnSolar: { o: SolarSystemObject; x: number; y: number; r: number }[] = [];
    for (const o of [...solarSystem].sort((a, b) => b.distance - a.distance)) {
        const isSmall = o.kind === "asteroid" || o.kind === "centaur" || (o.kind === "dwarfPlanet" && o.id !== "pluto");
        if (o.kind === "planet" || o.id === "pluto") {
            if (!layers.planets) {
                continue;
            }
        } else if (isSmall && !layers.smallBodies) {
            continue;
        }
        if (!visible(o.position)) {
            continue;
        }
        const p = projection(o.position);
        if (!p) {
            continue;
        }
        const trueRadius = o.diameter ? ((o.diameter / 3600) * pixelsPerDegree) / 2 : 0;
        let r: number;
        if (o.id === "sun") {
            r = Math.max(13, trueRadius);
        } else if (o.id === "moon") {
            r = Math.max(10, trueRadius);
        } else if (isSmall) {
            r = 6;
        } else {
            r = Math.max(Math.min(13, Math.max(6, 9 - o.magnitude * 0.9)), trueRadius);
        }
        if (o.id === "moon") {
            const sunPoint = sun?.position ?? o.position;
            const toward = geoInterpolate(o.position, sunPoint)(Math.min(1, 2 / Math.max(2, o.elongation)));
            const q = projection(toward);
            const angle = q ? Math.atan2(q[1] - p[1], q[0] - p[0]) : 0;
            drawMoon(ctx, p[0], p[1], r, o.illumination, angle, getObjectIconImage("moon", input.requestDraw), theme);
        } else {
            const image = getObjectIconImage(o.id, input.requestDraw);
            if (image) {
                const size = r * (64 / 22);
                ctx.globalAlpha = theme === "red" ? 0.75 : 1;
                ctx.drawImage(image, p[0] - size / 2, p[1] - size / 2, size, size);
                ctx.globalAlpha = 1;
            }
        }
        drawnSolar.push({ o, x: p[0], y: p[1], r });
        hits.push({ ref: { type: "solar", id: o.id }, x: p[0], y: p[1], radius: r, priority: 3 });
        labels.reserve(p[0] - r, p[1] - r, r * 2, r * 2);
    }

    // The ground below the horizon, the horizon line and the compass points.
    const nadir: SkyPoint = [(frame.zenith[0] + 180) % 360, -frame.zenith[1]];
    if (layers.ground && mode === "dome") {
        const g = ctx.createLinearGradient(0, 0, 0, height);
        g.addColorStop(0, palette.ground[0]);
        g.addColorStop(1, palette.ground[1]);
        ctx.fillStyle = g;
        ctx.beginPath();
        path(geoCircle().center(nadir).radius(90).precision(2)());
        ctx.fill();
    } else if (layers.ground && isGlobe) {
        ctx.fillStyle = theme === "light" ? "rgba(90, 140, 80, 0.18)" : "rgba(40, 90, 50, 0.28)";
        ctx.beginPath();
        path(geoCircle().center(nadir).radius(90).precision(2)());
        ctx.fill();
    }
    ctx.strokeStyle = palette.horizon;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    path(geoCircle().center(frame.zenith).radius(90).precision(2)());
    ctx.stroke();
    ctx.lineWidth = 1;
    if (mode === "chart") {
        ctx.fillStyle = palette.outside;
        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.arc(center[0], center[1], radius, 0, Math.PI * 2, true);
        ctx.fill("evenodd");
    }
    for (const [i, text] of texts.cardinals.entries()) {
        const azimuth = i * 45;
        const main = i % 2 === 0;
        const point = frame.toSky({ azimuth, altitude: mode === "chart" ? 0 : 1.5 });
        if (mode !== "chart" && !visible(frame.toSky({ azimuth, altitude: 0 }))) {
            continue;
        }
        const p = projection(point);
        if (!p) {
            continue;
        }
        let [x, y] = p;
        if (mode === "chart") {
            // Outside the rim of the chart.
            const dx = x - center[0];
            const dy = y - center[1];
            const d = Math.hypot(dx, dy) || 1;
            x = center[0] + (dx / d) * (radius + 14);
            y = center[1] + (dy / d) * (radius + 14);
        }
        labels.draw(text, x, y, font(main ? 15 : 12, main ? 700 : 600), palette.cardinal, "center");
    }

    // In the globe view: the zenith of the place as a pointer from the Earth.
    if (isGlobe) {
        const d = visibility.dot(zenith[0], zenith[1], zenith[2]);
        const p = projection(frame.zenith);
        if (p && d > visibility.limit) {
            ctx.strokeStyle = palette.cardinal;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(center[0], center[1]);
            ctx.lineTo(p[0], p[1]);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(p[0], p[1], 3, 0, Math.PI * 2);
            ctx.fillStyle = palette.cardinal;
            ctx.fill();
            ctx.lineWidth = 1;
        }
    }

    // The labels: the solar system objects first, then the stars, the constellations and the deep-sky objects.
    for (const { o, x, y, r } of drawnSolar) {
        labels.drawBeside(texts.solarSystemName(o.id), x, y, r + 1, font(13, 600), palette.planetLabel);
    }
    if (layers.starNames) {
        const nameLimit = Math.min(magnitudeLimit, 1.8 + Math.max(0, Math.log2(pixelsPerDegree / 3)) * 1.2);
        for (const h of starHits) {
            const s = starCatalog[h.i];
            if (s.mag > nameLimit) {
                break;
            }
            const text = s.name ?? (pixelsPerDegree > 12 ? s.designation : undefined);
            if (text) {
                labels.drawBeside(text, h.x, h.y, h.r, font(12), palette.label);
            }
        }
    }
    if (layers.constellationNames) {
        const maxRank = pixelsPerDegree < 2.5 ? 1 : pixelsPerDegree < 4 ? 2 : 3;
        for (const c of constellationCatalog) {
            if (c.rank > maxRank && c.id !== selectedConstellation) {
                continue;
            }
            if (!visible(c.pos)) {
                continue;
            }
            const p = projection(c.pos);
            if (!p) {
                continue;
            }
            const text = texts.constellationName(c.id).toUpperCase();
            const color = c.id === selectedConstellation ? palette.boundsSelected : palette.constellationLabel;
            if (labels.draw(text, p[0], p[1], font(11, 600), color, "center")) {
                hits.push({ ref: { type: "constellation", id: c.id }, x: p[0], y: p[1], radius: 14, priority: 0 });
            }
        }
    }
    if (layers.deepSky) {
        for (const h of hits) {
            if (h.ref.type !== "dso") {
                continue;
            }
            const name = pixelsPerDegree > 8 ? texts.deepSkyName(h.ref.id) : "";
            const text = name ? `${h.ref.id} ${name}` : h.ref.id;
            labels.drawBeside(text, h.x, h.y, h.radius, font(11), palette.dso[deepSkyGroup(deepSkyById(h.ref.id))]);
        }
    }

    // The selected object.
    if (selected) {
        const target = hits.find(h => sameObject(h.ref, selected));
        if (target && selected.type !== "constellation") {
            drawSelection(ctx, target.x, target.y, target.radius, palette.selection);
        }
    }

    // The rim of the globe.
    if (isGlobe) {
        ctx.strokeStyle = theme === "light" ? "rgba(60, 90, 140, 0.5)" : "rgba(140, 170, 230, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(center[0], center[1], radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
    }

    return hits;
};

const deepSkyTypes = new Map(deepSkyCatalog.map(d => [d.id, d.type]));
const deepSkyById = (id: string) => deepSkyTypes.get(id) ?? "g";

/** Finds the object nearest to a point of the map within a few pixels, preferring the important ones. */
const pickObject = (hits: HitTarget[], x: number, y: number, slop = 8): SkyObjectRef | null => {
    let best: HitTarget | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const h of hits) {
        const d = Math.hypot(h.x - x, h.y - y);
        if (d > h.radius + slop) {
            continue;
        }
        const score = d - h.priority * 4 - (h.ref.type === "star" ? h.radius : 0);
        if (score < bestScore) {
            bestScore = score;
            best = h;
        }
    }
    return best?.ref ?? null;
};

export type { HitTarget, MapLayers, MapTexts, MapTheme, RenderInput };
export { defaultLayers, pickObject, renderSky, starColor };
