import { faLayerGroup, faLocationDot, faMinus, faMoon, faPlus, faRotateLeft } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { IconChartDots3, IconCompass, IconPlanet, IconSphere, IconTelescope } from "@tabler/icons-react";
import { Button, Drawer, Popover, Segmented, Tooltip } from "antd";
import classNames from "classnames";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import versor from "versor";
import { isOrreryBodyId, type OrreryBodyId } from "../Astronomy/Orrery.ts";
import { getSolarSystem, SkyFrame, type SolarSystemId } from "../Astronomy/Sky.ts";
import { LayersPanel } from "../Components/LayersPanel.tsx";
import { ObjectDetails } from "../Components/ObjectDetails.tsx";
import { ObjectSearch } from "../Components/ObjectSearch.tsx";
import { SkyMap } from "../Components/SkyMap.tsx";
import { TimeBar } from "../Components/TimeBar.tsx";
import { TonightPanel } from "../Components/TonightPanel.tsx";
import { useAntdToken } from "../Context/AntdThemeContext.tsx";
import { readStored, useSettings, writeStored } from "../Context/SettingsContext.tsx";
import { useSkyNames } from "../Hooks/UseSkyNames.ts";
import { resolveObject, type SkyObjectRef } from "../Map/SkyObjects.ts";
import {
    clamp,
    defaultViewState,
    globeRotationFor,
    type MapInsets,
    makeProjection,
    type Rotation,
    type ViewMode,
    type ViewState,
    viewLimits,
    viewModes,
    wrap360,
} from "../Map/SkyProjection.ts";
import type { MapTheme } from "../Map/SkyRenderer.ts";
import { ConstellationPopup } from "../Popups/ConstellationPopup.tsx";
import { SolarSystemPopup } from "../Popups/SolarSystemPopup.tsx";
import type { BaseProps } from "../Types/BaseTypes.ts";
import { formatDateTime } from "../Utilities/Format.ts";

/** The props for the {@link SkyView} component. */
type SkyViewProps = {
    darkMode: boolean;
    /** The application buttons (theme, settings, about) for the top bar. */
    actions?: React.ReactNode;
    /** The application name and icon for the top bar. */
    brand?: React.ReactNode;
    onLocationClick: () => void;
} & BaseProps;

const viewStorageKey = "mapView";

const isViewState = (value: unknown): value is ViewState => {
    const v = value as ViewState | null;
    return (
        typeof v === "object" &&
        v !== null &&
        viewModes.includes(v.mode) &&
        typeof v.dome?.fov === "number" &&
        typeof v.chart?.zoom === "number" &&
        Array.isArray(v.chart?.offset) &&
        Array.isArray(v.globe?.rotation) &&
        typeof v.globe?.zoom === "number"
    );
};

const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

const useNarrow = () => {
    const query = "(max-width: 640px)";
    const [narrow, setNarrow] = React.useState(() => window.matchMedia(query).matches);
    React.useEffect(() => {
        const list = window.matchMedia(query);
        const onChange = () => setNarrow(list.matches);
        list.addEventListener?.("change", onChange);
        return () => list.removeEventListener?.("change", onChange);
    }, []);
    return narrow;
};

/**
 * The main view: the sky map filling the window with floating controls: the place and time, the search, the
 * view switch and the layers at the top, the time controls at the bottom, the object details and the night
 * overview in side panels.
 */
let SkyView = ({ className, darkMode, actions, brand, onLocationClick }: SkyViewProps) => {
    const { t, i18n } = useTranslation();
    const { token } = useAntdToken();
    const { place, hourCycle, layers, nightVision, scaleMapTexts } = useSettings();
    const { mapTexts } = useSkyNames();
    const narrow = useNarrow();
    const containerRef = React.useRef<HTMLDivElement>(null);
    const headerRef = React.useRef<HTMLElement>(null);
    const dockRef = React.useRef<HTMLElement>(null);
    const [insets, setInsets] = React.useState<MapInsets>({ top: 0, bottom: 0 });

    // The chart and the globe fit between the top bar and the time controls.
    React.useEffect(() => {
        const container = containerRef.current;
        const header = headerRef.current;
        const dock = dockRef.current;
        if (!container || !header || !dock) {
            return;
        }
        const measure = () => {
            const top = header.offsetTop + header.offsetHeight + 6;
            const bottom = container.clientHeight - dock.offsetTop + 6;
            setInsets(current => (current.top === top && current.bottom === bottom ? current : { top, bottom }));
        };
        const observer = new ResizeObserver(measure);
        observer.observe(container);
        observer.observe(header);
        observer.observe(dock);
        measure();
        return () => observer.disconnect();
    }, []);

    // The time: following the clock, set by hand or running at a speed.
    const [time, setTime] = React.useState(() => new Date());
    const [live, setLive] = React.useState(true);
    const [running, setRunning] = React.useState<-1 | 0 | 1>(0);
    const [speed, setSpeed] = React.useState(600);
    const [step, setStep] = React.useState(3600000);

    React.useEffect(() => {
        if (!live || running !== 0) {
            return;
        }
        setTime(new Date());
        const timer = window.setInterval(() => setTime(new Date()), 1000);
        return () => window.clearInterval(timer);
    }, [live, running]);

    React.useEffect(() => {
        if (running === 0) {
            return;
        }
        let handle = 0;
        let last = performance.now();
        const tick = (now: number) => {
            const dt = Math.min(250, now - last);
            last = now;
            setTime(previous => new Date(previous.getTime() + running * speed * dt));
            handle = requestAnimationFrame(tick);
        };
        handle = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(handle);
    }, [running, speed]);

    const changeTime = React.useCallback((value: Date) => {
        setLive(false);
        setTime(value);
    }, []);

    const goNow = React.useCallback(() => {
        setRunning(0);
        setLive(true);
        setTime(new Date());
    }, []);

    const changeRunning = React.useCallback((value: -1 | 0 | 1) => {
        setRunning(value);
        if (value !== 0) {
            setLive(false);
        }
    }, []);

    // The sky at the time and place.
    const frame = React.useMemo(() => new SkyFrame(time, place), [time, place]);
    const solarSystem = React.useMemo(() => getSolarSystem(frame), [frame]);
    const sunAltitude = React.useMemo(() => {
        const sun = solarSystem.find(o => o.id === "sun");
        return sun ? frame.toHorizontal(sun.position).altitude : -90;
    }, [frame, solarSystem]);

    // The view, remembered between visits.
    const [view, setView] = React.useState<ViewState>(() => readStored(viewStorageKey, isViewState, defaultViewState));
    const viewRef = React.useRef(view);
    viewRef.current = view;
    React.useEffect(() => {
        const timer = window.setTimeout(() => writeStored(viewStorageKey, view), 500);
        return () => window.clearTimeout(timer);
    }, [view]);
    const animation = React.useRef(0);
    const changeView = React.useCallback((update: (v: ViewState) => ViewState) => {
        cancelAnimationFrame(animation.current);
        setView(update);
    }, []);

    const [autoRotate, setAutoRotate] = React.useState(() =>
        readStored("autoRotate", v => typeof v === "boolean", false)
    );
    const changeAutoRotate = (value: boolean) => {
        setAutoRotate(value);
        writeStored("autoRotate", value);
    };

    // The selected object.
    const [selected, setSelected] = React.useState<SkyObjectRef | null>(null);
    const resolved = React.useMemo(
        () => (selected ? resolveObject(selected, solarSystem) : null),
        [selected, solarSystem]
    );

    /** Turns the view smoothly to the object. */
    const centerOn = React.useCallback(
        (ref: SkyObjectRef) => {
            const object = resolveObject(ref, solarSystem);
            if (!object) {
                return;
            }
            const from = viewRef.current;
            let to: ViewState = from;
            switch (from.mode) {
                case "dome": {
                    const h = frame.toHorizontal(object.position);
                    to = {
                        ...from,
                        dome: {
                            ...from.dome,
                            azimuth: h.azimuth,
                            altitude: clamp(h.altitude, viewLimits.domeAltitude.min, viewLimits.domeAltitude.max),
                        },
                    };
                    break;
                }
                case "globe":
                    to = { ...from, globe: { ...from.globe, rotation: globeRotationFor(object.position) } };
                    break;
                case "chart": {
                    const container = containerRef.current;
                    if (container && from.chart.zoom > 1) {
                        const map = makeProjection(from, frame, container.clientWidth, container.clientHeight, insets);
                        const p = map.projection(object.position);
                        if (p) {
                            to = {
                                ...from,
                                chart: {
                                    ...from.chart,
                                    offset: [
                                        from.chart.offset[0] - (p[0] - (map.center[0] - from.chart.offset[0])),
                                        from.chart.offset[1] - (p[1] - (map.center[1] - from.chart.offset[1])),
                                    ],
                                },
                            };
                        }
                    }
                    break;
                }
            }
            const azimuthDelta = ((to.dome.azimuth - from.dome.azimuth + 540) % 360) - 180;
            const rotate = versor.interpolate(from.globe.rotation, to.globe.rotation);
            const start = performance.now();
            cancelAnimationFrame(animation.current);
            const tick = (now: number) => {
                const k = ease(Math.min(1, (now - start) / 700));
                setView({
                    ...to,
                    dome: {
                        ...to.dome,
                        azimuth: wrap360(from.dome.azimuth + azimuthDelta * k),
                        altitude: from.dome.altitude + (to.dome.altitude - from.dome.altitude) * k,
                    },
                    globe: { ...to.globe, rotation: rotate(k) as Rotation },
                    chart: {
                        ...to.chart,
                        offset: [
                            from.chart.offset[0] + (to.chart.offset[0] - from.chart.offset[0]) * k,
                            from.chart.offset[1] + (to.chart.offset[1] - from.chart.offset[1]) * k,
                        ],
                    },
                });
                if (k < 1) {
                    animation.current = requestAnimationFrame(tick);
                }
            };
            animation.current = requestAnimationFrame(tick);
        },
        [frame, solarSystem, insets]
    );

    const pick = React.useCallback(
        (ref: SkyObjectRef) => {
            setSelected(ref);
            centerOn(ref);
        },
        [centerOn]
    );

    const zoom = (factor: number) =>
        changeView(v => {
            switch (v.mode) {
                case "dome":
                    return {
                        ...v,
                        dome: {
                            ...v.dome,
                            fov: clamp(v.dome.fov / factor, viewLimits.domeFov.min, viewLimits.domeFov.max),
                        },
                    };
                case "chart":
                    return {
                        ...v,
                        chart: {
                            ...v.chart,
                            zoom: clamp(v.chart.zoom * factor, viewLimits.chartZoom.min, viewLimits.chartZoom.max),
                        },
                    };
                case "globe":
                    return {
                        ...v,
                        globe: {
                            ...v.globe,
                            zoom: clamp(v.globe.zoom * factor, viewLimits.globeZoom.min, viewLimits.globeZoom.max),
                        },
                    };
            }
        });

    const resetView = () =>
        changeView(v => {
            switch (v.mode) {
                case "dome":
                    return { ...v, dome: defaultViewState.dome };
                case "chart":
                    return { ...v, chart: defaultViewState.chart };
                case "globe": {
                    // Show the sky of the place: the zenith tilted toward the viewer.
                    const z = frame.zenith;
                    return { ...v, globe: { rotation: [-z[0], -z[1] * 0.6, 0], zoom: defaultViewState.globe.zoom } };
                }
            }
        });

    const changeMode = (mode: ViewMode) => {
        changeView(v => {
            if (mode === "globe" && v.mode !== "globe") {
                // Open the globe facing the part of the sky that was in view.
                const center = frame.toSky({ azimuth: v.dome.azimuth, altitude: v.dome.altitude });
                return { ...v, mode, globe: { ...v.globe, rotation: globeRotationFor(center) } };
            }
            return { ...v, mode };
        });
    };

    // The side panels float between the top bar and the time controls on a wide screen.
    const sideStyle = { "--side-top": `${insets.top}px`, "--side-bottom": `${insets.bottom}px` } as React.CSSProperties;

    const theme: MapTheme = nightVision ? "red" : darkMode ? "dark" : "light";
    const [tonightOpen, setTonightOpen] = React.useState(false);
    const [layersOpen, setLayersOpen] = React.useState(false);
    const [constellationsOpen, setConstellationsOpen] = React.useState(false);
    const [figureId, setFigureId] = React.useState<string | null>(null);

    const showFigure = (id: string | null) => {
        setFigureId(id);
        setConstellationsOpen(true);
    };

    const [solarSystemOpen, setSolarSystemOpen] = React.useState(false);
    const [solarBodyId, setSolarBodyId] = React.useState<OrreryBodyId | null>(null);

    const showSolarSystem = (id: SolarSystemId | null) => {
        setSolarBodyId(id && isOrreryBodyId(id) ? id : null);
        setSolarSystemOpen(true);
    };

    const modeIcons: Record<ViewMode, React.ReactNode> = {
        dome: <IconTelescope size={16} aria-hidden />,
        chart: <IconCompass size={16} aria-hidden />,
        globe: <IconSphere size={16} aria-hidden />,
    };

    return (
        <div
            className={classNames(SkyView.name, className, { "SkyView-night": nightVision })}
            ref={containerRef}
            style={
                {
                    "--glass": `color-mix(in srgb, ${token.colorBgElevated} ${darkMode ? 72 : 82}%, transparent)`,
                    "--glass-border": token.colorBorderSecondary,
                    "--glass-shadow": token.boxShadowSecondary,
                } as React.CSSProperties
            }
        >
            <SkyMap
                frame={frame}
                solarSystem={solarSystem}
                sunAltitude={sunAltitude}
                view={view}
                onViewChange={changeView}
                layers={layers}
                mapTheme={theme}
                selected={selected}
                onSelect={setSelected}
                texts={mapTexts}
                scaleTextsWithZoom={scaleMapTexts}
                autoRotate={autoRotate && view.mode === "globe"}
                insets={insets}
            />

            <header className="SkyView-top SkyView-chrome" ref={headerRef}>
                <div className="SkyView-glass SkyView-place">
                    {brand}
                    <Tooltip title={t("app.changeLocation")}>
                        <Button
                            type="text"
                            icon={<FontAwesomeIcon icon={faLocationDot} />}
                            onClick={onLocationClick}
                            className="SkyView-location"
                            aria-label={`${t("app.changeLocation")}: ${place.name}`}
                        >
                            <span className="SkyView-location-name">{place.name}</span>
                        </Button>
                    </Tooltip>
                    <span className="SkyView-time">
                        {formatDateTime(time, place.timeZone, i18n.language, hourCycle)}
                    </span>
                </div>
                <div className="SkyView-spacer" />
                <div className="SkyView-glass SkyView-tools">
                    <ObjectSearch onPick={pick} />
                    <Segmented<ViewMode>
                        aria-label={t("view.mode")}
                        value={view.mode}
                        onChange={changeMode}
                        options={viewModes.map(mode => ({
                            value: mode,
                            label: (
                                <Tooltip title={t(`view.${mode}Hint`)}>
                                    <span className="SkyView-mode">
                                        {modeIcons[mode]}
                                        {!narrow && <span>{t(`view.${mode}`)}</span>}
                                    </span>
                                </Tooltip>
                            ),
                        }))}
                    />
                    <Popover
                        content={<LayersPanel autoRotate={autoRotate} onAutoRotateChange={changeAutoRotate} />}
                        title={t("layers.title")}
                        trigger="click"
                        placement="bottomRight"
                        open={layersOpen}
                        onOpenChange={setLayersOpen}
                    >
                        <Tooltip title={t("app.layers")}>
                            <Button icon={<FontAwesomeIcon icon={faLayerGroup} />} aria-label={t("app.layers")} />
                        </Tooltip>
                    </Popover>
                    <Tooltip title={t("app.constellations")}>
                        <Button
                            icon={<IconChartDots3 size={16} aria-hidden />}
                            aria-label={t("app.constellations")}
                            onClick={() => showFigure(null)}
                        />
                    </Tooltip>
                    <Tooltip title={t("app.solarSystem")}>
                        <Button
                            icon={<IconPlanet size={16} aria-hidden />}
                            aria-label={t("app.solarSystem")}
                            onClick={() => showSolarSystem(null)}
                        />
                    </Tooltip>
                    <Tooltip title={t("app.tonight")}>
                        <Button
                            icon={<FontAwesomeIcon icon={faMoon} />}
                            aria-label={t("app.tonight")}
                            type={tonightOpen ? "primary" : "default"}
                            onClick={() => setTonightOpen(value => !value)}
                        />
                    </Tooltip>
                    {actions}
                </div>
            </header>

            <div className="SkyView-zoom SkyView-glass SkyView-chrome">
                <Tooltip title={t("view.zoomIn")} placement="left">
                    <Button
                        type="text"
                        icon={<FontAwesomeIcon icon={faPlus} />}
                        aria-label={t("view.zoomIn")}
                        onClick={() => zoom(1.3)}
                    />
                </Tooltip>
                <Tooltip title={t("view.zoomOut")} placement="left">
                    <Button
                        type="text"
                        icon={<FontAwesomeIcon icon={faMinus} />}
                        aria-label={t("view.zoomOut")}
                        onClick={() => zoom(1 / 1.3)}
                    />
                </Tooltip>
                <Tooltip title={t("view.reset")} placement="left">
                    <Button
                        type="text"
                        icon={<FontAwesomeIcon icon={faRotateLeft} />}
                        aria-label={t("view.reset")}
                        onClick={resetView}
                    />
                </Tooltip>
            </div>

            <footer className="SkyView-dock SkyView-glass SkyView-chrome" ref={dockRef}>
                <TimeBar
                    time={time}
                    timeZone={place.timeZone}
                    hourCycle={hourCycle}
                    live={live}
                    running={running}
                    speed={speed}
                    step={step}
                    onTimeChange={changeTime}
                    onNow={goNow}
                    onRunningChange={changeRunning}
                    onSpeedChange={setSpeed}
                    onStepChange={setStep}
                />
            </footer>

            <Drawer
                open={resolved !== null}
                onClose={() => setSelected(null)}
                mask={false}
                closable={false}
                placement={narrow ? "bottom" : "right"}
                size={narrow ? "50vh" : 380}
                rootClassName={classNames("SkyView-side", { "SkyView-night-root": nightVision })}
                rootStyle={sideStyle}
            >
                {resolved && (
                    <ObjectDetails
                        object={resolved}
                        frame={frame}
                        place={place}
                        hourCycle={hourCycle}
                        onCenter={() => centerOn(resolved.ref)}
                        onClose={() => setSelected(null)}
                        onSelect={pick}
                        onShowFigure={showFigure}
                        onShowSolarSystem={showSolarSystem}
                    />
                )}
            </Drawer>

            <Drawer
                open={tonightOpen}
                onClose={() => setTonightOpen(false)}
                mask={false}
                placement={narrow ? "bottom" : "left"}
                size={narrow ? "60vh" : 380}
                title={t("tonight.title", { place: place.name })}
                rootClassName={classNames("SkyView-side", { "SkyView-night-root": nightVision })}
                rootStyle={sideStyle}
            >
                <TonightPanel
                    frame={frame}
                    solarSystem={solarSystem}
                    place={place}
                    hourCycle={hourCycle}
                    onPick={ref => {
                        pick(ref);
                        if (narrow) {
                            setTonightOpen(false);
                        }
                    }}
                />
            </Drawer>

            <ConstellationPopup
                visible={constellationsOpen}
                constellationId={figureId}
                darkMode={darkMode}
                onClose={() => setConstellationsOpen(false)}
                onShowOnMap={id => {
                    setConstellationsOpen(false);
                    pick({ type: "constellation", id });
                }}
            />

            <SolarSystemPopup
                visible={solarSystemOpen}
                bodyId={solarBodyId}
                time={time}
                onClose={() => setSolarSystemOpen(false)}
                onShowOnMap={id => {
                    setSolarSystemOpen(false);
                    pick({ type: "solar", id });
                }}
            />
        </div>
    );
};

SkyView = styled(SkyView)`
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    .SkyView-glass {
        background: var(--glass);
        border: 1px solid var(--glass-border);
        box-shadow: var(--glass-shadow);
        backdrop-filter: blur(10px);
        border-radius: 12px;
    }
    .SkyView-top {
        position: absolute;
        top: 10px;
        left: 10px;
        right: 10px;
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 10px;
        pointer-events: none;
        > * {
            pointer-events: auto;
        }
    }
    .SkyView-spacer {
        flex: 1;
        pointer-events: none;
    }
    .SkyView-place,
    .SkyView-tools {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        padding: 6px 10px;
    }
    .SkyView-location {
        max-width: 40vw;
        font-weight: 600;
    }
    .SkyView-location-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .SkyView-time {
        font-variant-numeric: tabular-nums;
        opacity: 0.85;
        padding-right: 4px;
    }
    .SkyView-mode {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    .SkyView-zoom {
        position: absolute;
        right: 10px;
        bottom: 100px;
        display: flex;
        flex-direction: column;
        padding: 4px;
    }
    .SkyView-dock {
        position: absolute;
        left: 50%;
        bottom: 12px;
        transform: translateX(-50%);
        max-width: calc(100% - 20px);
        padding: 8px 12px;
    }
    &.SkyView-night .SkyView-chrome {
        filter: grayscale(1) sepia(1) saturate(5) hue-rotate(-50deg) brightness(0.75);
    }
    @media (max-width: 640px) {
        .SkyView-spacer {
            display: none;
        }
        .SkyView-place,
        .SkyView-tools {
            width: 100%;
            justify-content: space-between;
        }
        .SkyView-zoom {
            bottom: 160px;
        }
        .SkyView-dock {
            left: 10px;
            right: 10px;
            transform: none;
        }
    }
`;

export { SkyView };
