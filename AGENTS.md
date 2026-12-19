# Agent instructions

## Changes go through pull requests

- Never commit or push directly to `develop` (the default and CI branch).
- For every change, create a branch from an up-to-date `develop`, named `feature/<short-description>`
  (or `fix/<short-description>` for bug fixes), commit there, push it and open a pull request into `develop`.
- Keep follow-up commits for the same change on the same PR branch. Pull requests are merged by rebasing.

## Before opening or updating a pull request

Run these and make sure they pass:

```bash
npm run lint
npx tsc -b
npm test
```

## Versioning

The app uses [Semantic Versioning](https://semver.org) (`MAJOR.MINOR.PATCH`) with `version` in `package.json` as
the only source. In a PR that changes the app, bump it with `npm version <major|minor|patch> --no-git-tag-version`:
MAJOR for incompatible changes (minor while the version is `0.x`), MINOR for new features, PATCH for bug fixes;
docs-, test- or tooling-only changes need no bump. When the PR is merged into `develop`, the Release workflow
creates the `vX.Y.Z` tag and a GitHub release automatically; never create release tags by hand.

## Conventions

- File names are PascalCase (enforced by Biome), e.g. `src/Views/HomeView.tsx`.
- Components are styled with styled-components (`let Component = …; Component = styled(Component)\`…\``) and
  combine class names with `classnames`.
- Every UI text goes through i18next (`t("section.key")`). Add new keys to `src/Localization/Locales/En.ts` and the
  same keys to every other language; the tests check that the keys and placeholders match.
- The application name, description, copyright, URLs and icon live in `app.config.json`; do not hard-code them.

## Checking changes in the browser

- `.claude/launch.json` has two dev server entries, `dev` (port 5173) and `dev-alt` (port 5174), so a second
  session can run its own server when the first port is taken.
