/**
 * The icons of the Sun, the planets, the dwarf planets and the asteroids: small shaded globes drawn for this
 * app (MIT, like the app), used both on the map (canvas images) and in the lists. The Moon is drawn on the map
 * with its true phase instead (see `SkyRenderer.ts`); its icon here is for the lists.
 */
import type { SolarSystemId } from "../Astronomy/Sky.ts";

/** A shaded ball with a light from the upper left: a radial gradient from the light color to the dark one. */
const ball = (id: string, light: string, mid: string, dark: string) =>
    `<radialGradient id="${id}" cx="35%" cy="32%" r="75%"><stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`;

/** A soft shadow on the night side, over the details, so every globe looks round. */
const shade = `<radialGradient id="shade" cx="30%" cy="28%" r="85%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient>`;

const svg = (defs: string, body: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${defs}${shade}<clipPath id="disc"><circle cx="32" cy="32" r="22"/></clipPath></defs>${body}</svg>`;

/** A globe of radius 22 at the center with details clipped to it and the shading on top. */
const globe = (fill: string, details = "") =>
    `<circle cx="32" cy="32" r="22" fill="${fill}"/><g clip-path="url(#disc)">${details}</g><circle cx="32" cy="32" r="22" fill="url(#shade)"/>`;

/** An irregular rocky body (asteroid) with craters. */
const rock = (light: string, mid: string, dark: string, path: string, craters: string) =>
    svg(
        ball("r", light, mid, dark),
        `<path d="${path}" fill="url(#r)"/><g fill="${dark}" opacity="0.55">${craters}</g><path d="${path}" fill="url(#shade)"/>`
    );

/** The bodies with an icon: the solar system objects of the map and the Earth of the solar system view. */
type IconBodyId = SolarSystemId | "earth";

const icons: Record<IconBodyId, string> = {
    sun: svg(
        `<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0.45" stop-color="#ffd54a" stop-opacity="0.9"/><stop offset="1" stop-color="#ff9800" stop-opacity="0"/></radialGradient>${ball("s", "#fffbe0", "#ffd23f", "#f08a00")}`,
        `<circle cx="32" cy="32" r="31" fill="url(#glow)"/><g stroke="#ffc107" stroke-width="3" stroke-linecap="round">${Array.from(
            { length: 12 },
            (_, i) => {
                const a = (i * Math.PI) / 6;
                const r1 = 24;
                const r2 = i % 2 === 0 ? 30 : 28;
                return `<line x1="${(32 + r1 * Math.cos(a)).toFixed(1)}" y1="${(32 + r1 * Math.sin(a)).toFixed(1)}" x2="${(32 + r2 * Math.cos(a)).toFixed(1)}" y2="${(32 + r2 * Math.sin(a)).toFixed(1)}"/>`;
            }
        ).join("")}</g><circle cx="32" cy="32" r="20" fill="url(#s)"/>`
    ),
    moon: svg(
        ball("m", "#f4f4f0", "#c9c9c2", "#7d7d78"),
        globe(
            "url(#m)",
            `<g fill="#8f8f88" opacity="0.6"><ellipse cx="25" cy="24" rx="7" ry="5"/><ellipse cx="38" cy="30" rx="5" ry="6"/><ellipse cx="30" cy="40" rx="6" ry="4"/><circle cx="42" cy="42" r="2.5"/></g>`
        )
    ),
    mercury: svg(
        ball("p", "#e6e2dc", "#a8a29a", "#5e5953"),
        globe(
            "url(#p)",
            `<g fill="none" stroke="#6f6a63" stroke-width="1.5" opacity="0.7"><circle cx="24" cy="26" r="4"/><circle cx="38" cy="22" r="2.5"/><circle cx="36" cy="38" r="5"/><circle cx="22" cy="40" r="2"/><circle cx="45" cy="32" r="2"/></g>`
        )
    ),
    venus: svg(
        ball("p", "#fff8e1", "#f3d98b", "#b8913a"),
        globe(
            "url(#p)",
            `<g fill="none" stroke="#fff3c4" stroke-width="3" opacity="0.65" stroke-linecap="round"><path d="M8 26 C20 20 30 30 44 24 S58 22 60 24"/><path d="M6 36 C18 32 28 40 42 34 S56 34 60 36"/><path d="M10 45 C22 42 34 48 50 44"/></g>`
        )
    ),
    earth: svg(
        ball("p", "#bfe3ff", "#3d7fd9", "#123a7a"),
        globe(
            "url(#p)",
            `<g fill="#4f9a4a"><path d="M14 20 C20 14 28 16 30 22 C31 28 24 30 22 36 C20 40 14 38 12 32 C11 27 11 23 14 20Z"/><path d="M36 30 C40 26 48 28 50 34 C52 40 46 48 40 48 C36 46 38 40 35 36 C34 34 34 32 36 30Z"/></g><g fill="#ffffff" opacity="0.75"><path d="M10 15 C18 11 30 12 38 15 C30 17 20 17 10 15Z"/><path d="M24 44 C30 41 40 42 48 40 C42 45 32 47 24 44Z"/></g><ellipse cx="32" cy="52" rx="13" ry="3.5" fill="#f4fbff"/>`
        )
    ),
    mars: svg(
        ball("p", "#ffb48a", "#d9622b", "#7a2a0c"),
        globe(
            "url(#p)",
            `<ellipse cx="32" cy="11" rx="11" ry="4" fill="#fff4ee"/><g fill="#8c3412" opacity="0.6"><path d="M14 30 C20 26 26 34 32 30 S42 26 46 32 C42 36 34 34 28 38 S18 36 14 30Z"/><ellipse cx="40" cy="44" rx="5" ry="3"/></g>`
        )
    ),
    jupiter: svg(
        ball("p", "#fff1dc", "#e2b98a", "#8a6038"),
        globe(
            "url(#p)",
            `<g opacity="0.85"><rect x="8" y="19" width="48" height="4" fill="#b07a4a"/><rect x="8" y="26" width="48" height="3" fill="#f6e3c8"/><rect x="8" y="31" width="48" height="5" fill="#a86a3d"/><rect x="8" y="40" width="48" height="3" fill="#c79567"/><rect x="8" y="46" width="48" height="2" fill="#9b6a42"/></g><ellipse cx="39" cy="38.5" rx="5" ry="2.8" fill="#c0442a"/>`
        )
    ),
    saturn: svg(
        `${ball("p", "#fff4d6", "#e6c37a", "#94733a")}<linearGradient id="ring" x1="0" x2="1"><stop offset="0" stop-color="#cdb57d"/><stop offset="0.5" stop-color="#f7e7b5"/><stop offset="1" stop-color="#a58d57"/></linearGradient>`,
        `<g transform="rotate(-20 32 32)"><path d="M3 32 A29 9 0 0 1 61 32" fill="none" stroke="url(#ring)" stroke-width="4" opacity="0.7"/><circle cx="32" cy="32" r="17" fill="url(#p)"/><g opacity="0.6"><rect x="15" y="26" width="34" height="3" fill="#c9a160"/><rect x="15" y="33" width="34" height="2" fill="#b38b4c"/></g><circle cx="32" cy="32" r="17" fill="url(#shade)"/><path d="M3 32 A29 9 0 0 0 61 32" fill="none" stroke="url(#ring)" stroke-width="4"/></g>`
    ),
    uranus: svg(
        ball("p", "#e7fbff", "#8fd8e6", "#3a8fa3"),
        `<ellipse cx="32" cy="32" rx="6" ry="29" fill="none" stroke="#bfeff7" stroke-width="1.5" opacity="0.55" transform="rotate(8 32 32)"/>${globe("url(#p)", `<circle cx="34" cy="20" r="6" fill="#d8f7fc" opacity="0.5"/>`)}`
    ),
    neptune: svg(
        ball("p", "#a9c8ff", "#3f6fe0", "#132f80"),
        globe(
            "url(#p)",
            `<g opacity="0.7"><rect x="8" y="22" width="48" height="2" fill="#6f95f2"/><rect x="8" y="40" width="48" height="2" fill="#2b54c0"/></g><ellipse cx="26" cy="34" rx="5" ry="3" fill="#0f2466"/><ellipse cx="38" cy="27" rx="3" ry="1.2" fill="#e8f0ff" opacity="0.8"/>`
        )
    ),
    pluto: svg(
        ball("p", "#f3e3cf", "#c69e78", "#6b4a30"),
        globe(
            "url(#p)",
            `<path d="M34 30 C34 25 41 24 41 29 C41 24 48 25 47 31 C46 36 40 39 38 43 C36 39 34 35 34 30Z" fill="#fbf2e6"/><g fill="#7a4f2f" opacity="0.6"><ellipse cx="20" cy="38" rx="8" ry="5"/></g>`
        )
    ),
    ceres: svg(
        ball("p", "#d9d9d9", "#8e8e8e", "#454545"),
        globe(
            "url(#p)",
            `<circle cx="27" cy="28" r="2.2" fill="#ffffff"/><circle cx="29.5" cy="29" r="1.2" fill="#ffffff"/><g fill="none" stroke="#5a5a5a" stroke-width="1.5" opacity="0.7"><circle cx="38" cy="36" r="5"/><circle cx="22" cy="40" r="3"/><circle cx="40" cy="22" r="2.5"/></g>`
        )
    ),
    pallas: rock(
        "#dad6cf",
        "#9a948b",
        "#4e4a45",
        "M14 30 C12 20 24 10 34 12 C46 13 54 22 51 34 C49 46 38 54 26 51 C16 48 15 40 14 30Z",
        `<circle cx="26" cy="26" r="4"/><circle cx="38" cy="36" r="3"/><circle cx="30" cy="42" r="2"/>`
    ),
    juno: rock(
        "#e3d9c6",
        "#a69373",
        "#5a4b34",
        "M12 34 C11 24 20 14 32 14 C44 14 53 24 52 32 C51 42 43 50 32 50 C21 50 13 44 12 34Z",
        `<circle cx="40" cy="26" r="5"/><circle cx="24" cy="38" r="3"/>`
    ),
    vesta: rock(
        "#e0dbd2",
        "#a39b8d",
        "#524b41",
        "M10 32 C10 20 22 11 33 11 C46 11 54 22 54 33 C54 44 44 53 32 53 C19 53 10 44 10 32Z",
        `<ellipse cx="32" cy="46" rx="12" ry="5"/><circle cx="24" cy="24" r="3"/><circle cx="40" cy="28" r="2.5"/>`
    ),
    chiron: svg(
        `${ball("p", "#d6e6f0", "#7f98a8", "#3a4a55")}<radialGradient id="coma" cx="50%" cy="50%" r="50%"><stop offset="0.3" stop-color="#bfe6ff" stop-opacity="0.6"/><stop offset="1" stop-color="#bfe6ff" stop-opacity="0"/></radialGradient>`,
        `<circle cx="32" cy="32" r="31" fill="url(#coma)"/><path d="M20 32 C19 24 26 19 33 20 C41 21 45 27 44 34 C43 41 37 45 30 44 C23 43 20 38 20 32Z" fill="url(#p)"/>`
    ),
    orcus: svg(
        ball("p", "#d7dbe3", "#8d96a6", "#40485a"),
        globe("url(#p)", `<g fill="#5b6475" opacity="0.5"><ellipse cx="40" cy="34" rx="7" ry="9"/></g>`)
    ),
    haumea: svg(
        ball("p", "#f4f6f8", "#b9c1c9", "#5d6670"),
        `<ellipse cx="32" cy="32" rx="28" ry="14" fill="url(#p)" transform="rotate(-15 32 32)"/><ellipse cx="38" cy="30" rx="5" ry="3" fill="#a3383a" opacity="0.7" transform="rotate(-15 32 32)"/><ellipse cx="32" cy="32" rx="28" ry="14" fill="url(#shade)" transform="rotate(-15 32 32)"/>`
    ),
    quaoar: svg(
        ball("p", "#e9c7b5", "#a7705a", "#523125"),
        globe("url(#p)", `<g fill="#7d4c3a" opacity="0.5"><ellipse cx="26" cy="36" rx="9" ry="5"/></g>`)
    ),
    makemake: svg(
        ball("p", "#ffd9c7", "#d98a6a", "#7a3b26"),
        globe("url(#p)", `<g fill="#f6e0d2" opacity="0.6"><ellipse cx="34" cy="22" rx="10" ry="4"/></g>`)
    ),
    gonggong: svg(
        ball("p", "#ffc1b0", "#c4553c", "#5e1f12"),
        globe("url(#p)", `<g fill="#8f3523" opacity="0.5"><ellipse cx="40" cy="38" rx="8" ry="6"/></g>`)
    ),
    eris: svg(
        ball("p", "#ffffff", "#d9dde3", "#8b929c"),
        globe("url(#p)", `<g fill="#b8bec7" opacity="0.5"><ellipse cx="38" cy="38" rx="6" ry="4"/></g>`)
    ),
    sedna: svg(
        ball("p", "#ff9f87", "#c23a1f", "#5b130a"),
        globe("url(#p)", `<g fill="#e46a4f" opacity="0.4"><ellipse cx="26" cy="26" rx="8" ry="5"/></g>`)
    ),
};

/** Gets the SVG of the icon of a solar system object. */
const getObjectIconSvg = (id: IconBodyId) => icons[id];

/** Gets the icon of a solar system object as a data URL for an `<img>` or a canvas image. */
const getObjectIconUrl = (id: IconBodyId) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(icons[id])}`;

const images = new Map<IconBodyId, HTMLImageElement>();

/**
 * Gets the icon of a solar system object as a loaded image for drawing on a canvas; `null` until it has loaded.
 * @param onLoad Called once the image has loaded, to draw the map again.
 */
const getObjectIconImage = (id: IconBodyId, onLoad: () => void): HTMLImageElement | null => {
    let image = images.get(id);
    if (!image) {
        image = new Image();
        image.onload = onLoad;
        image.src = getObjectIconUrl(id);
        images.set(id, image);
    }
    return image.complete && image.naturalWidth > 0 ? image : null;
};

export type { IconBodyId };
export { getObjectIconImage, getObjectIconSvg, getObjectIconUrl };
