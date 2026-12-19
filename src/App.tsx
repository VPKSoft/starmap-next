import * as React from "react";
import "./App.css";
import { faMoon, faSun } from "@fortawesome/free-regular-svg-icons";
import { faGear, faInfo } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Button, Switch, Tooltip } from "antd";
import classNames from "classnames";
import { useTranslation } from "react-i18next";
import { styled } from "styled-components";
import { useAntdTheme, useAntdToken } from "./Context/AntdThemeContext.tsx";
import { AboutPopup } from "./Popups/AboutPopup.tsx";
import { LocationPopup } from "./Popups/LocationPopup.tsx";
import { SettingsPopup } from "./Popups/SettingsPopup.tsx";
import { PwaBadge } from "./PwaBadge.tsx";
import type { BaseProps } from "./Types/BaseTypes.ts";
import { useLocalStorage } from "./Utilities/UseLocalStorage.tsx";
import { appName } from "./Utilities/Version.ts";
import { SkyView } from "./Views/SkyView.tsx";

const appIconUrl = `${import.meta.env.BASE_URL}pwa-64x64.png`;

/**
 * The application shell: the sky view with the application buttons (dark mode, settings, about) in its top bar,
 * the dialogs and the PWA update toast.
 */
let App = ({ className }: BaseProps) => {
    // Local storage
    const [setItem, , getItem] = useLocalStorage();

    // Antd theme selection design token
    const { token } = useAntdToken();

    // Pure state
    const { setTheme, updateBackground } = useAntdTheme();
    const [aboutPopupVisible, setAboutPopupVisible] = React.useState(false);
    const [settingsPopupVisible, setSettingsPopupVisible] = React.useState(false);
    const [locationPopupVisible, setLocationPopupVisible] = React.useState(false);
    const { t } = useTranslation();

    // Persistent state: a sky map starts dark.
    const [darkMode, setDarkMode] = React.useState<boolean>(getItem<boolean>("darkMode", true));

    React.useEffect(() => {
        setTheme?.(darkMode ? "dark" : "light");
        updateBackground?.(token);
    }, [darkMode, setTheme, updateBackground, token]);

    React.useEffect(() => {
        setItem("darkMode", darkMode);
    }, [darkMode, setItem]);

    const onLightDarkSwitchChangeEventHandler = React.useCallback((checked: boolean) => {
        setDarkMode(checked);
    }, []);

    const showAboutClick = React.useCallback(() => {
        setAboutPopupVisible(true);
    }, []);

    return (
        <div id="App" className={classNames(className, App.name)}>
            <SkyView
                darkMode={darkMode}
                onLocationClick={() => setLocationPopupVisible(true)}
                brand={
                    <span className="App-brand">
                        <img src={appIconUrl} alt="" width={28} height={28} />
                        <span className="App-title">{appName}</span>
                    </span>
                }
                actions={
                    <>
                        <Switch
                            className="App-toolbar-switch"
                            checkedChildren={<FontAwesomeIcon icon={faMoon} />}
                            unCheckedChildren={<FontAwesomeIcon icon={faSun} />}
                            checked={darkMode}
                            onChange={onLightDarkSwitchChangeEventHandler}
                            aria-label={t("app.darkMode")}
                        />
                        <Tooltip title={t("app.settings")}>
                            <Button //
                                icon={<FontAwesomeIcon icon={faGear} />}
                                onClick={() => setSettingsPopupVisible(true)}
                                className="Toolbar-button"
                                aria-label={t("app.settings")}
                            />
                        </Tooltip>
                        <Tooltip title={t("app.about")}>
                            <Button //
                                icon={<FontAwesomeIcon icon={faInfo} />}
                                onClick={showAboutClick}
                                className="Toolbar-button"
                                aria-label={t("app.about")}
                            />
                        </Tooltip>
                    </>
                }
            />

            <AboutPopup //
                visible={aboutPopupVisible}
                onClose={() => setAboutPopupVisible(false)}
                darkMode={darkMode}
            />

            <SettingsPopup //
                visible={settingsPopupVisible}
                onClose={() => setSettingsPopupVisible(false)}
            />

            <LocationPopup //
                visible={locationPopupVisible}
                onClose={() => setLocationPopupVisible(false)}
            />

            <PwaBadge />
        </div>
    );
};

App = styled(App)`
    display: flex;
    flex-direction: column;
    height: 100vh;
    height: 100dvh;
    .App-brand {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        img {
            border-radius: 6px;
        }
    }
    .App-title {
        font-size: 16px;
        font-weight: bold;
        white-space: nowrap;
    }
    .App-toolbar-switch {
        align-self: center;
    }
    .Toolbar-button {
        min-width: 32px;
    }
`;

export { App };
