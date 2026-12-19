import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { describe, expect, it } from "vitest";
import { App } from "./App.tsx";
import { AntdThemeProvider } from "./Context/AntdThemeContext.tsx";
import { SettingsProvider } from "./Context/SettingsContext.tsx";
import { appConfig } from "./Utilities/AppConfig.ts";

const renderApp = () =>
    render(
        <AntdThemeProvider>
            <AntdApp>
                <SettingsProvider>
                    <App />
                </SettingsProvider>
            </AntdApp>
        </AntdThemeProvider>
    );

describe("App", () => {
    it("shows the application name, the place and the sky map", () => {
        renderApp();
        expect(screen.getByText(appConfig.name)).toBeInTheDocument();
        expect(screen.getByText("Mikkeli")).toBeInTheDocument();
        expect(screen.getByRole("img", { name: "Sky map" })).toBeInTheDocument();
    });

    it("remembers dark mode, which is on by default", async () => {
        renderApp();
        await userEvent.click(screen.getByRole("switch", { name: "Dark mode" }));
        expect(localStorage.getItem("darkMode")).toBe("false");
    });

    it("finds an object and shows its details", async () => {
        renderApp();
        await userEvent.type(screen.getByRole("combobox", { name: "Find an object" }), "Sirius");
        await userEvent.click(await screen.findByText("Sirius", { selector: "strong" }));
        expect(await screen.findByRole("heading", { name: "Sirius" })).toBeInTheDocument();
        expect(screen.getByText("α CMa · HIP 32349")).toBeInTheDocument();
    });

    it("shows the copyright and the license in the About dialog", async () => {
        renderApp();
        await userEvent.click(screen.getByRole("button", { name: "About" }));
        expect(await screen.findByText(new RegExp(`Copyright © ${appConfig.copyrightYears}`))).toBeInTheDocument();
        expect(screen.getByText(/MIT License/)).toBeInTheDocument();
    });
});
