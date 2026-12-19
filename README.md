# StarMap Next

An interactive sky map: stars, constellations, planets and deep-sky objects for any place and time, with a rotatable 3D celestial globe.

**Use it online:** https://vpksoft.github.io/starmap-next/ — open it in a browser, or install it as an app from the browser's address bar or menu (*Install app* / *Add to Home Screen*). It works offline after the first visit.

StarMap Next re-implements the archived [StarMap](https://github.com/VPKSoft/StarMap) and [StarMap2D](https://github.com/VPKSoft/StarMap2D) in React and TypeScript, with a new layout.

## Features
- Three views: **Sky** (the dome above you, drag to look around), **Chart** (the whole visible sky, north up) and **3D globe** (the celestial sphere around the Earth, freely rotatable with inertia and an optional slow spin).
- About 5 000 stars to magnitude 6.5 with names and colors, 88 constellations with figures, names and boundaries, the Milky Way, Messier and other bright deep-sky objects, the ecliptic and equatorial/horizontal grids.
- The Sun, the Moon (with its true phase and orientation), the planets, Pluto, the largest asteroids and dwarf planets, each with its own icon.
- Daylight and twilight sky colors, the ground below the horizon, dark, light and red night-vision themes.
- Object details: magnitude, distance, phase, size, coordinates, rise, transit and set times.
- *Tonight* panel: sky condition, sunrise and sunset, twilights, the Moon and the planets.
- Time controls: any date and time in the place's own time zone, steps, animation forwards and backwards, *Now*.
- Location from a map, search or the device, as in [rise-set-calendar](https://github.com/VPKSoft/rise-set-calendar).
- Search for stars, planets, constellations and deep-sky objects. English and Finnish.

## Development
```bash
npm install
npm run dev
```

- `npm run build`: type-check and build into `dist`
- `npm test`: run the unit and component tests (Vitest); `npm run test:watch` to watch
- `npm run lint`: run Biome lint, format and check; `npm run lint-fix` to fix
- `npm run generate-pwa-assets`: regenerate the PWA icons from `public/app-icon.svg`
- `npm run build-sky-data`: regenerate the star, constellation, deep-sky and Milky Way data in `src/Data` from d3-celestial

The application name, description, colors, copyright and URLs are in `app.config.json`.

Every push to `develop` is built and published to GitHub Pages by `.github/workflows/deploy-pages.yml` once GitHub Pages is on (*GitHub Actions* source in the [repository settings](https://github.com/VPKSoft/starmap-next/settings/pages)); until then the workflow is skipped.
A merge that changes the version in `package.json` creates a `vX.Y.Z` tag and a GitHub release (`.github/workflows/release.yml`).

## Credits
- [Astronomy Engine](https://github.com/cosinekitty/astronomy) (MIT): positions, coordinate frames, rise and set, twilights, phases, constellations
- [astronomia](https://github.com/commenthol/astronomia) (MIT): orbits of the asteroids and dwarf planets
- Orbital elements: [JPL Small-Body Database](https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html)
- Star, constellation, deep-sky and Milky Way data: [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD-3-Clause), from the Hipparcos catalogue and others
- [d3-geo](https://github.com/d3/d3-geo) (ISC) and [versor](https://github.com/Fil/versor) (ISC): projections and globe rotation
- [Tabler Icons](https://tabler.io/icons) (MIT): user interface and deep-sky object icons; the solar system icons are drawn for this app
- Maps and place search: [OpenStreetMap](https://www.openstreetmap.org/copyright) and [Open-Meteo](https://open-meteo.com/)

## License
[MIT](LICENSE) © 2026 VPKSoft
