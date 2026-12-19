import config from "../../app.config.json";

/** The credit shown in the About dialog for an app icon made by someone else. */
type IconCredit = {
    /** The name of the icon's author. */
    author: string;
    /** The name of the site the icon comes from (the link text). */
    source: string;
    /** The URL of the icon. */
    url: string;
};

/** The application settings of `app.config.json`, written by `npm run initialize`. */
type AppConfig = {
    /** The full application name (title, About dialog, PWA manifest). */
    name: string;
    /** The short name for the PWA manifest (home screen label). */
    shortName: string;
    /** A one-line description (PWA manifest, HTML description). */
    description: string;
    /** The PWA theme color. */
    themeColor: string;
    /** The PWA splash screen background color. */
    backgroundColor: string;
    /** The copyright holder shown in the About dialog and in LICENSE. */
    copyrightHolder: string;
    /** The copyright years, e.g. `2025-2026`. */
    copyrightYears: string;
    /** The URL of the author (GitHub profile or home page). */
    authorUrl: string;
    /** The URL of the source code repository. */
    repositoryUrl: string;
    /** The URL where the app is hosted. */
    appUrl: string;
    /** The source image of the PWA icons, relative to the project root. */
    icon: string;
    /** The credit for an icon made by someone else, or `null`. */
    iconCredit: IconCredit | null;
};

/** The application settings. */
const appConfig: AppConfig = config;

export type { AppConfig, IconCredit };
export { appConfig };
