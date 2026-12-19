import { Slider, Switch, Typography } from "antd";
import classNames from "classnames";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import { useSettings } from "../Context/SettingsContext.tsx";
import type { MapLayers } from "../Map/SkyRenderer.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";

type BooleanLayer = { [K in keyof MapLayers]: MapLayers[K] extends boolean ? K : never }[keyof MapLayers];

const groups: { title: "groupSky" | "groupLines" | "groupObjects" | "groupLabels"; layers: BooleanLayer[] }[] = [
    { title: "groupSky", layers: ["milkyWay", "daylight", "ground", "starColors"] },
    {
        title: "groupLines",
        layers: ["constellationLines", "constellationBoundaries", "ecliptic", "equatorialGrid", "horizontalGrid"],
    },
    { title: "groupObjects", layers: ["planets", "smallBodies", "deepSky"] },
    { title: "groupLabels", layers: ["constellationNames", "starNames"] },
];

/** The props for the {@link LayersPanel} component. */
type LayersPanelProps = {
    /** The globe turns slowly by itself. */
    autoRotate: boolean;
    onAutoRotateChange: (value: boolean) => void;
} & BaseProps;

/** Switches for the layers of the map, the faintest stars shown and the night vision colors. */
let LayersPanel = ({ className, autoRotate, onAutoRotateChange }: LayersPanelProps) => {
    const { t } = useTranslation();
    const { layers, setLayers, nightVision, setNightVision } = useSettings();

    return (
        <div className={classNames(LayersPanel.name, className)}>
            {groups.map(group => (
                <section key={group.title}>
                    <Typography.Title level={5}>{t(`layers.${group.title}`)}</Typography.Title>
                    {group.layers.map(layer => (
                        <label key={layer} className="LayersPanel-row">
                            <span>{t(`layers.${layer}`)}</span>
                            <Switch
                                size="small"
                                checked={layers[layer]}
                                onChange={checked => setLayers({ [layer]: checked })}
                            />
                        </label>
                    ))}
                </section>
            ))}
            <section>
                <Typography.Title level={5}>{t("layers.magnitudeLimit")}</Typography.Title>
                <Slider
                    aria-label={t("layers.magnitudeLimit")}
                    min={1}
                    max={6.5}
                    step={0.5}
                    value={layers.magnitudeLimit}
                    onChange={value => setLayers({ magnitudeLimit: value })}
                    marks={{ 1: "1", 3: "3", 5: "5", 6.5: "6.5" }}
                />
                <Typography.Text type="secondary" className="LayersPanel-hint">
                    {t("layers.magnitudeHint")}
                </Typography.Text>
            </section>
            <section>
                <label className="LayersPanel-row">
                    <span>{t("app.nightVision")}</span>
                    <Switch size="small" checked={nightVision} onChange={setNightVision} />
                </label>
                <label className="LayersPanel-row">
                    <span>{t("view.autoRotate")}</span>
                    <Switch size="small" checked={autoRotate} onChange={onAutoRotateChange} />
                </label>
            </section>
        </div>
    );
};

LayersPanel = styled(LayersPanel)`
    display: flex;
    flex-direction: column;
    gap: 14px;
    width: 280px;
    max-width: 100%;
    section h5 {
        margin: 0 0 6px;
        font-size: 13px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        opacity: 0.75;
    }
    .LayersPanel-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 3px 0;
        cursor: pointer;
    }
    .LayersPanel-hint {
        font-size: 12px;
    }
`;

export { LayersPanel };
