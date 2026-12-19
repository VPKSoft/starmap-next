import * as React from "react";
import { isValidTimeZone } from "../Astronomy/Zoned.ts";
import { defaultPlace, isValidCoordinate, type Place } from "../Geo/Geocoding.ts";
import { defaultLayers, type MapLayers } from "../Map/SkyRenderer.ts";
import type { HourCycle } from "../Utilities/Format.ts";

/** The settings of the map, remembered in this browser. */
type MapSettings = {
    /** The place the sky is calculated for. */
    place: Place;
    /** The clock of the times. */
    hourCycle: HourCycle;
    /** The layers and options of the map. */
    layers: MapLayers;
    /** Red night vision colors, to keep the eyes dark-adapted at the telescope. */
    nightVision: boolean;
    /** Makes the map texts larger as the map is zoomed in. */
    scaleMapTexts: boolean;
};

type SettingsContextPayload = MapSettings & {
    setPlace: (place: Place) => void;
    setHourCycle: (value: HourCycle) => void;
    setLayers: (update: Partial<MapLayers>) => void;
    setNightVision: (value: boolean) => void;
    setScaleMapTexts: (value: boolean) => void;
};

/** The localStorage keys of the settings (JSON-encoded like the other UI preferences). */
const settingsStorageKeys = {
    place: "place",
    hourCycle: "hourCycle",
    layers: "mapLayers",
    nightVision: "nightVision",
    scaleMapTexts: "scaleMapTexts",
} as const;

const readStored = <T,>(key: string, isValid: (value: unknown) => value is T, fallback: T): T => {
    try {
        const raw = localStorage.getItem(key);
        const value: unknown = raw ? JSON.parse(raw) : null;
        return isValid(value) ? value : fallback;
    } catch {
        return fallback;
    }
};

const writeStored = (key: string, value: unknown) => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Storage can be unavailable; the setting then applies to this session only.
    }
};

/** Gets a value indicating whether a stored value is a usable place. */
const isPlace = (value: unknown): value is Place => {
    const p = value as Place | null;
    return (
        typeof p === "object" &&
        p !== null &&
        typeof p.name === "string" &&
        typeof p.latitude === "number" &&
        typeof p.longitude === "number" &&
        isValidCoordinate(p.latitude, p.longitude) &&
        typeof p.timeZone === "string" &&
        isValidTimeZone(p.timeZone)
    );
};

const isHourCycle = (value: unknown): value is HourCycle => value === "h23" || value === "h12";

const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Reads the stored layers over the defaults, so layers added in later versions get their default. */
const readLayers = (): MapLayers => {
    const stored = readStored(settingsStorageKeys.layers, isObject, {});
    const layers = { ...defaultLayers };
    for (const key of Object.keys(defaultLayers) as (keyof MapLayers)[]) {
        const value = stored[key];
        if (typeof value === typeof defaultLayers[key]) {
            (layers as Record<string, unknown>)[key] = value;
        }
    }
    return layers;
};

const SettingsContext = React.createContext<SettingsContextPayload | null>(null);

type Props = { children?: React.ReactNode };

/** Provides the map settings and remembers their changes. */
const SettingsProvider = ({ children }: Props) => {
    const [place, setPlaceState] = React.useState(() => readStored(settingsStorageKeys.place, isPlace, defaultPlace));
    const [hourCycle, setHourCycleState] = React.useState(() =>
        readStored<HourCycle>(settingsStorageKeys.hourCycle, isHourCycle, "h23")
    );
    const [layers, setLayersState] = React.useState(readLayers);
    const [nightVision, setNightVisionState] = React.useState(() =>
        readStored(settingsStorageKeys.nightVision, isBoolean, false)
    );
    const [scaleMapTexts, setScaleMapTextsState] = React.useState(() =>
        readStored(settingsStorageKeys.scaleMapTexts, isBoolean, false)
    );

    const setPlace = React.useCallback((value: Place) => {
        setPlaceState(value);
        writeStored(settingsStorageKeys.place, value);
    }, []);

    const setHourCycle = React.useCallback((value: HourCycle) => {
        setHourCycleState(value);
        writeStored(settingsStorageKeys.hourCycle, value);
    }, []);

    const setLayers = React.useCallback((update: Partial<MapLayers>) => {
        setLayersState(current => {
            const next = { ...current, ...update };
            writeStored(settingsStorageKeys.layers, next);
            return next;
        });
    }, []);

    const setNightVision = React.useCallback((value: boolean) => {
        setNightVisionState(value);
        writeStored(settingsStorageKeys.nightVision, value);
    }, []);

    const setScaleMapTexts = React.useCallback((value: boolean) => {
        setScaleMapTextsState(value);
        writeStored(settingsStorageKeys.scaleMapTexts, value);
    }, []);

    const value = React.useMemo(
        () => ({
            place,
            hourCycle,
            layers,
            nightVision,
            scaleMapTexts,
            setPlace,
            setHourCycle,
            setLayers,
            setNightVision,
            setScaleMapTexts,
        }),
        [
            place,
            hourCycle,
            layers,
            nightVision,
            scaleMapTexts,
            setPlace,
            setHourCycle,
            setLayers,
            setNightVision,
            setScaleMapTexts,
        ]
    );

    return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

/** Gets the map settings; must be used inside a {@link SettingsProvider}. */
const useSettings = () => {
    const context = React.useContext(SettingsContext);
    if (!context) {
        throw new Error("useSettings must be used inside a SettingsProvider.");
    }
    return context;
};

export type { MapSettings };
export { isPlace, readStored, SettingsProvider, settingsStorageKeys, useSettings, writeStored };
