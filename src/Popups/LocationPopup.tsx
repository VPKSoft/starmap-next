import { faLocationCrosshairs, faMagnifyingGlass, faMapLocationDot } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { App, AutoComplete, Button, Form, Input, InputNumber, Modal, Select, Space, Typography } from "antd";
import classNames from "classnames";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import { getTimeZones, getUtcOffsetMinutes } from "../Astronomy/Zoned.ts";
import { LocationMap } from "../Components/LocationMap.tsx";
import { useSettings } from "../Context/SettingsContext.tsx";
import {
    getDeviceLocation,
    getElevation,
    getTimeZoneAt,
    isValidCoordinate,
    type Place,
    reverseGeocode,
    searchPlaces,
} from "../Geo/Geocoding.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";
import { formatLatitude, formatLongitude, formatUtcOffset } from "../Utilities/Format.ts";

/** The props for the {@link LocationPopup} component. */
type LocationPopupProps = {
    visible: boolean;
    onClose: () => void;
} & BaseProps;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * The location of the calculations. A place can be searched by name (Open-Meteo / GeoNames), taken from the
 * device, picked on an OpenStreetMap map or typed in as coordinates. The time zone follows the coordinates.
 */
let LocationPopup = ({ className, visible, onClose }: LocationPopupProps) => {
    const { t, i18n } = useTranslation();
    const { message } = App.useApp();
    const { place, setPlace } = useSettings();
    const language = i18n.language;

    const [draft, setDraft] = React.useState<Place>(place);
    const [query, setQuery] = React.useState("");
    const [results, setResults] = React.useState<Place[]>([]);
    const [searching, setSearching] = React.useState(false);
    const [locating, setLocating] = React.useState(false);
    const [naming, setNaming] = React.useState(false);
    const [showMap, setShowMap] = React.useState(false);
    const reverseAbort = React.useRef<AbortController | null>(null);

    // Start from the current place each time the popup opens.
    React.useEffect(() => {
        if (visible) {
            setDraft(place);
            setQuery("");
            setResults([]);
        }
    }, [visible, place]);

    // Search as the user types, after a pause; a newer search cancels the older one.
    React.useEffect(() => {
        if (query.trim().length < 2) {
            setResults([]);
            setSearching(false);
            return;
        }
        const controller = new AbortController();
        setSearching(true);
        const timer = window.setTimeout(() => {
            searchPlaces(query, language, controller.signal)
                .then(places => setResults(places))
                .catch((error: unknown) => {
                    if (!controller.signal.aborted) {
                        void message.error(t("location.searchFailed", { error: errorText(error) }));
                    }
                })
                .finally(() => {
                    if (!controller.signal.aborted) {
                        setSearching(false);
                    }
                });
        }, 350);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [query, language, message, t]);

    const timeZones = React.useMemo(() => {
        const now = new Date();
        return getTimeZones().map(zone => ({
            value: zone,
            label: `${zone.replace(/_/g, " ")} (${formatUtcOffset(getUtcOffsetMinutes(now, zone))})`,
        }));
    }, []);

    /** Moves the draft to the coordinates and looks up the name of the place there. */
    const pickCoordinates = React.useCallback(
        (latitude: number, longitude: number, elevation?: number) => {
            setDraft(d => ({
                ...d,
                latitude,
                longitude,
                elevation: elevation ?? d.elevation,
                timeZone: getTimeZoneAt(latitude, longitude),
            }));
            reverseAbort.current?.abort();
            const controller = new AbortController();
            reverseAbort.current = controller;
            setNaming(true);
            const sameDraft = (d: Place) => d.latitude === latitude && d.longitude === longitude;
            reverseGeocode(latitude, longitude, language, controller.signal)
                .then(found =>
                    setDraft(d => (sameDraft(d) ? { ...d, name: found.name, description: found.description } : d))
                )
                .catch(() => undefined)
                .finally(() => {
                    if (reverseAbort.current === controller) {
                        setNaming(false);
                    }
                });
            if (elevation === undefined) {
                void getElevation(latitude, longitude, controller.signal).then(value =>
                    setDraft(d => (sameDraft(d) ? { ...d, elevation: value ?? 0 } : d))
                );
            }
        },
        [language]
    );

    const locateDevice = async () => {
        setLocating(true);
        try {
            const location = await getDeviceLocation();
            pickCoordinates(location.latitude, location.longitude, location.elevation);
        } catch (error) {
            void message.error(t("location.locationFailed", { error: errorText(error) }));
        } finally {
            setLocating(false);
        }
    };

    const choose = (index: string) => {
        const found = results[Number(index)];
        if (found) {
            reverseAbort.current?.abort();
            setNaming(false);
            setDraft(found);
            setQuery("");
            setResults([]);
        }
    };

    const coordinatesValid = isValidCoordinate(draft.latitude, draft.longitude);
    const nameValid = draft.name.trim().length > 0;

    const apply = () => {
        setPlace({ ...draft, name: draft.name.trim() });
        onClose();
    };

    return (
        <Modal
            title={t("location.title")}
            open={visible}
            onCancel={onClose}
            onOk={apply}
            okText={t("common.ok")}
            cancelText={t("common.cancel")}
            okButtonProps={{ disabled: !coordinatesValid || !nameValid }}
            width={640}
            centered
            destroyOnHidden
        >
            <Form layout="vertical" className={classNames(LocationPopup.name, className)}>
                <Form.Item label={t("location.search")} extra={t("location.searchHint")}>
                    <AutoComplete
                        value={query}
                        onSearch={setQuery}
                        onChange={setQuery}
                        onSelect={choose}
                        options={results.map((r, i) => ({
                            value: String(i),
                            label: (
                                <div style={{ display: "flex", flexDirection: "column", whiteSpace: "normal" }}>
                                    <strong>{r.name}</strong>
                                    {r.description && <span>{r.description}</span>}
                                    <span style={{ opacity: 0.65, fontSize: "0.85em" }}>
                                        {formatLatitude(r.latitude)}, {formatLongitude(r.longitude)}
                                    </span>
                                </div>
                            ),
                        }))}
                        notFoundContent={query.trim().length >= 2 && !searching ? t("location.noResults") : undefined}
                    >
                        <Input
                            aria-label={t("location.search")}
                            placeholder={t("location.searchPlaceholder")}
                            prefix={<FontAwesomeIcon icon={faMagnifyingGlass} />}
                            allowClear
                        />
                    </AutoComplete>
                </Form.Item>

                <Space wrap className="LocationPopup-actions">
                    <Button
                        icon={<FontAwesomeIcon icon={faLocationCrosshairs} />}
                        loading={locating}
                        onClick={() => void locateDevice()}
                    >
                        {t("location.useMyLocation")}
                    </Button>
                    <Button
                        icon={<FontAwesomeIcon icon={faMapLocationDot} />}
                        onClick={() => setShowMap(value => !value)}
                        type={showMap ? "primary" : "default"}
                    >
                        {showMap ? t("location.hideMap") : t("location.pickOnMap")}
                    </Button>
                </Space>

                {showMap && (
                    <div className="LocationPopup-map">
                        <LocationMap
                            latitude={coordinatesValid ? draft.latitude : 0}
                            longitude={coordinatesValid ? draft.longitude : 0}
                            onPick={(latitude, longitude) => pickCoordinates(latitude, longitude)}
                            label={t("location.pickOnMap")}
                        />
                        <Typography.Text type="secondary" className="LocationPopup-hint">
                            {t("location.mapHint")}
                        </Typography.Text>
                    </div>
                )}

                <Form.Item
                    label={t("location.name")}
                    validateStatus={nameValid ? undefined : "error"}
                    help={nameValid ? draft.description : t("location.nameRequired")}
                >
                    <Input
                        aria-label={t("location.name")}
                        value={draft.name}
                        disabled={naming}
                        onChange={e => setDraft(d => ({ ...d, name: e.target.value, description: undefined }))}
                    />
                </Form.Item>

                <div className="LocationPopup-row">
                    <Form.Item label={t("location.latitude")} validateStatus={coordinatesValid ? undefined : "error"}>
                        <InputNumber
                            aria-label={t("location.latitude")}
                            value={draft.latitude}
                            min={-90}
                            max={90}
                            step={0.0001}
                            precision={5}
                            onChange={value => value !== null && setDraft(d => ({ ...d, latitude: value }))}
                        />
                    </Form.Item>
                    <Form.Item label={t("location.longitude")} validateStatus={coordinatesValid ? undefined : "error"}>
                        <InputNumber
                            aria-label={t("location.longitude")}
                            value={draft.longitude}
                            min={-180}
                            max={180}
                            step={0.0001}
                            precision={5}
                            onChange={value => value !== null && setDraft(d => ({ ...d, longitude: value }))}
                        />
                    </Form.Item>
                    <Form.Item label={t("location.elevation")}>
                        <InputNumber
                            aria-label={t("location.elevation")}
                            value={draft.elevation ?? 0}
                            min={-500}
                            max={9000}
                            onChange={value => setDraft(d => ({ ...d, elevation: value ?? 0 }))}
                        />
                    </Form.Item>
                </div>
                {!coordinatesValid && <Typography.Text type="danger">{t("location.invalid")}</Typography.Text>}

                <Form.Item label={t("location.timeZone")}>
                    <Space.Compact className="LocationPopup-zone">
                        <Select
                            aria-label={t("location.timeZone")}
                            showSearch={{ optionFilterProp: "label" }}
                            value={draft.timeZone}
                            options={timeZones}
                            onChange={timeZone => setDraft(d => ({ ...d, timeZone }))}
                        />
                        <Button
                            disabled={!coordinatesValid}
                            onClick={() => setDraft(d => ({ ...d, timeZone: getTimeZoneAt(d.latitude, d.longitude) }))}
                        >
                            {t("location.timeZoneFromCoordinates")}
                        </Button>
                    </Space.Compact>
                </Form.Item>

                <Typography.Text type="secondary" className="LocationPopup-hint">
                    {t("location.privacy")}
                </Typography.Text>
            </Form>
        </Modal>
    );
};

LocationPopup = styled(LocationPopup)`
    margin-top: 16px;
    .LocationPopup-actions {
        margin-bottom: 16px;
    }
    .LocationPopup-map {
        margin-bottom: 16px;
    }
    .LocationPopup-hint {
        display: block;
        margin-top: 4px;
        font-size: 0.85em;
    }
    .LocationPopup-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
        .ant-input-number {
            width: 100%;
        }
    }
    .LocationPopup-zone {
        width: 100%;
        .ant-select {
            flex: 1;
            min-width: 0;
        }
    }
    @media (max-width: 560px) {
        .LocationPopup-row {
            grid-template-columns: 1fr;
            gap: 0;
        }
    }
`;

export { LocationPopup };
