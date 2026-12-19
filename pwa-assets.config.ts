import { defineConfig, minimal2023Preset as preset } from "@vite-pwa/assets-generator/config";
import appConfig from "./app.config.json";

// The PWA icons (favicon, 64/192/512 px, maskable and Apple touch icons) are generated from the icon in app.config.json.
export default defineConfig({
    headLinkOptions: {
        preset: "2023",
    },
    preset,
    images: [appConfig.icon],
});
