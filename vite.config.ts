import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import appConfig from "./app.config.json";

/** Escapes a value for an HTML attribute or text node. */
const escapeHtml = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Fills the %APP_NAME% and %APP_DESCRIPTION% placeholders of index.html from app.config.json. */
const appConfigHtml = (): Plugin => ({
    name: "app-config-html",
    transformIndexHtml: html =>
        html
            .replace(/%APP_NAME%/g, escapeHtml(appConfig.name))
            .replace(/%APP_DESCRIPTION%/g, escapeHtml(appConfig.description)),
});

// https://vitejs.dev/config/
export default defineConfig({
    // The URL path the app is served from. GitHub Pages serves it from /<repository name>/ (set by the deploy workflow).
    base: process.env.BASE_PATH ?? "/",
    plugins: [
        react(),
        appConfigHtml(),
        VitePWA({
            registerType: "prompt",
            injectRegister: false,

            pwaAssets: {
                disabled: false,
                config: true,
            },

            manifest: {
                name: appConfig.name,
                short_name: appConfig.shortName,
                description: appConfig.description,
                theme_color: appConfig.themeColor,
                background_color: appConfig.backgroundColor,
            },

            workbox: {
                globPatterns: ["**/*.{js,css,html,svg,png,ico}"],
                cleanupOutdatedCaches: true,
                clientsClaim: true,
            },

            devOptions: {
                enabled: false,
                navigateFallback: "index.html",
                suppressWarnings: true,
                type: "module",
            },
        }),
    ],
});
