import {
    IconChartDots3,
    IconCircleDot,
    IconCloud,
    IconGalaxy,
    IconSparkles,
    IconStars,
    IconStarsFilled,
} from "@tabler/icons-react";
import classNames from "classnames";
import { styled } from "styled-components";
import type { SolarSystemId } from "../Astronomy/Sky.ts";
import type { ObjectKind } from "../Hooks/UseSkyNames.ts";
import { getObjectIconUrl } from "../Map/ObjectIcons.ts";
import { starColor } from "../Map/SkyRenderer.ts";
import type { BaseProps } from "../Types/BaseTypes.ts";

/** The props for the {@link ObjectIcon} component. */
type ObjectIconProps = {
    kind: ObjectKind;
    /** The solar system object, for its own picture. */
    solarId?: SolarSystemId;
    /** The B−V color index of a star. */
    bv?: number;
    size?: number;
} & BaseProps;

/**
 * The icon of a sky object: the drawn globe of a solar system object, a colored star, or a Tabler icon
 * (MIT, https://tabler.io/icons) for the deep-sky objects and the constellations.
 */
let ObjectIcon = ({ className, kind, solarId, bv, size = 24 }: ObjectIconProps) => {
    const classes = classNames(ObjectIcon.name, className);
    if (solarId) {
        return <img className={classes} src={getObjectIconUrl(solarId)} width={size} height={size} alt="" />;
    }
    const props = { className: classes, size, stroke: 1.6, "aria-hidden": true };
    switch (kind) {
        case "star": {
            const color = starColor(bv ?? 0.6);
            return (
                <svg className={classes} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" fill={color} opacity="0.18" />
                    <circle cx="12" cy="12" r="5.5" fill={color} />
                </svg>
            );
        }
        case "galaxy":
            return <IconGalaxy {...props} color="#ff8a8a" />;
        case "openCluster":
            return <IconStars {...props} color="#ffd866" />;
        case "globularCluster":
            return <IconStarsFilled {...props} color="#ffb35c" />;
        case "nebula":
            return <IconCloud {...props} color="#7ee0a1" />;
        case "planetaryNebula":
            return <IconCircleDot {...props} color="#7fd7ff" />;
        case "supernovaRemnant":
            return <IconSparkles {...props} color="#c9a0ff" />;
        default:
            return <IconChartDots3 {...props} color="#8fb0ff" />;
    }
};

ObjectIcon = styled(ObjectIcon)`
    flex: none;
    display: inline-block;
    vertical-align: middle;
`;

export { ObjectIcon };
