# HentaiHere for Suwatte

Unofficial English-language HentaiHere source plugin for Suwatte.

**Adults only.** HentaiHere states that its website is restricted to adults. This source is marked Mature and does not attempt to forge, skip, or bypass HentaiHere's age confirmation.

## Features in this first implementation

- Search by title
- Browse pages
- Sort options for updated, newest, most read, highest rated, and other site sort labels
- Home feeds for recently updated and trending
- Title details, artist credit, tags, and completion status
- Chapter list
- Reader page extraction

## Build

Requires Node.js 22 or newer. The source selects the WebKit runtime for compatibility with its generated bundle syntax.

```sh
npm install
npx suwatte build
```

The installable bundles and source-list output are written to `dist/`.

## Important testing notes

This is an initial implementation based on HentaiHere's publicly visible HTML structure. The website uses client-side interactions and may change its HTML, query parameters, or reader markup. The source must be compiled and tested in Suwatte before it should be considered working. In particular, verify:

1. HentaiHere's own age confirmation is completed through its supported website flow.
2. Search and browse URLs return the expected results.
3. The source can parse all chapter links.
4. Reader image URLs resolve correctly on the device.

If HentaiHere returns an age wall, the source stops and displays an explanatory error rather than bypassing it.

## Project layout

- `src/sources/en-hentaihere/index.ts` — Suwatte source delegate
- `package.json` — toolchain dependency and scripts
- `tsconfig.json` — TypeScript configuration
