# Third-Party Notices & Attributions

《离岸48小时 · Offshore 48 Hours》 bundles and references the following third-party fonts, geographic datasets, photographs, audio recordings, and build/test libraries.

## 1. Fonts (SIL Open Font License 1.1)

Subsets of the following typefaces are embedded in the single-file offline HTML distribution under the **SIL Open Font License, Version 1.1** (https://openfontlicense.org/):

- **Noto Serif SC** & **Noto Sans SC** — Copyright Google LLC. Licensed under SIL OFL 1.1.
- **Newsreader** (`@fontsource-variable/newsreader`) — Production Type. Licensed under SIL OFL 1.1.
- **IBM Plex Mono** (`@fontsource/ibm-plex-mono`) — Copyright IBM Corp. Licensed under SIL OFL 1.1.

## 2. Geographic Data & Basemaps

- **OpenStreetMap derived vector coastline, roads, streets, water bodies, and buildings** (`research/geo/`, `app/fonts/detail-geo.json`, `app/fonts/ext-coast.json`):
  - Data © OpenStreetMap contributors, available under the **Open Database License (ODbL 1.0)** (https://opendatacommons.org/licenses/odbl/).
  - Any derived database redistributed from these extracts remains subject to ODbL share-alike obligations.
- **Online & Baked Demonstration Basemap Tiles**:
  - Aerial imagery © Microsoft Bing Aerial (displayed for non-commercial educational/competition demonstration; offline backup relies exclusively on embedded local basemaps).
  - Topographic tiles © Esri World Topo Map (for demonstration only).
  - Map depictions are schematic/informational and must **not** be used for marine navigation.

## 3. Photographs (17 Embedded Real-Place Photos)

All 17 embedded photographs are sourced from **Wikimedia Commons** (CC BY 3.0, CC BY-SA 2.0 / 3.0 / 4.0) and **NASA Johnson Space Center** (Public Domain, ISS065-E-31198). For offline single-file delivery, photos were proportionally resized to <= 1200 px on the longest side and converted to WebP without altering attribution metadata.

- Full per-photo author, source URL, and license links are stored in `research/photos/manifest.json`, displayed in-app under **航程 → 图片来源 / Photo credits**, and listed in `finals/04_资料与试用/图片与资料来源.md`.

## 4. Field Audio Recordings (CC0 1.0 Public Domain Dedication)

- `research/sound/coast-waves.mp3` — Recorded by **Archos** (Shenzhen, 2020-05-30), Freesound #521602, **CC0 1.0** (https://creativecommons.org/publicdomain/zero/1.0/).
- `research/sound/street-market.mp3` — Recorded by **polymorpheva** (Wan Chai, Hong Kong, 2010-02-19), Freesound #91392, **CC0 1.0** (https://creativecommons.org/publicdomain/zero/1.0/).

## 5. Build & Test Dependencies

- **esbuild** — MIT License (https://github.com/evanw/esbuild)
- **ESLint** — MIT License (https://github.com/eslint/eslint)
- **playwright-core** — Apache-2.0 License (https://github.com/microsoft/playwright)
