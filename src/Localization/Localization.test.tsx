import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { afterEach, describe, expect, it } from "vitest";
import { SettingsProvider } from "../Context/SettingsContext.tsx";
import { SettingsPopup } from "../Popups/SettingsPopup.tsx";
import { getStoredLanguage, i18next, languageStorageKey, setLanguage } from "./I18n.ts";
import { en } from "./Locales/En.ts";
import { fi } from "./Locales/Fi.ts";

/** Flattens a translation tree into "a.b.c" → text. */
const flatten = (tree: object, prefix = ""): Map<string, string> => {
    const result = new Map<string, string>();
    for (const [key, value] of Object.entries(tree)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === "string") {
            result.set(path, value);
        } else {
            for (const [k, v] of flatten(value as object, path)) {
                result.set(k, v);
            }
        }
    }
    return result;
};

const placeholders = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();

afterEach(async () => {
    localStorage.clear();
    await i18next.changeLanguage("en");
});

describe("translations", () => {
    it("have the same keys in every language", () => {
        expect([...flatten(fi).keys()].sort()).toEqual([...flatten(en).keys()].sort());
    });

    it("use the same placeholders in every language", () => {
        const finnish = flatten(fi);
        for (const [key, text] of flatten(en)) {
            expect({ key, placeholders: placeholders(finnish.get(key) ?? "") }).toEqual({
                key,
                placeholders: placeholders(text),
            });
        }
    });

    it("translate the nested keys and the placeholders", () => {
        expect(i18next.t("bodies.jupiter")).toBe("Jupiter");
        expect(i18next.t("details.moonPhases.fullMoon")).toBe("Full moon");
        expect(i18next.t("tonight.title", { place: "Mikkeli" })).toBe("Tonight at Mikkeli");
    });
});

describe("language", () => {
    it("defaults to English and remembers the chosen language", async () => {
        expect(getStoredLanguage()).toBe("en");
        await setLanguage("fi");
        expect(localStorage.getItem(languageStorageKey)).toBe('"fi"');
        expect(getStoredLanguage()).toBe("fi");
        expect(i18next.t("app.settings")).toBe("Asetukset");
        expect(document.documentElement.lang).toBe("fi");
    });

    it("ignores an unsupported stored language", () => {
        localStorage.setItem(languageStorageKey, '"xx"');
        expect(getStoredLanguage()).toBe("en");
    });

    it("can be changed in the settings", async () => {
        render(
            <AntdApp>
                <SettingsProvider>
                    <SettingsPopup visible onClose={() => undefined} />
                </SettingsProvider>
            </AntdApp>
        );
        await userEvent.click(screen.getByRole("combobox", { name: "Language" }));
        await userEvent.click(await screen.findByText("Suomi"));
        await waitFor(() => expect(i18next.language).toBe("fi"));
    });
});
