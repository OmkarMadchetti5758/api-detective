# API Detective

> Understand every API request. Debug every response.

API Detective is a Chrome DevTools panel for inspecting and debugging API
requests. It runs entirely in your browser: **no data ever leaves your machine.**

![CI](https://github.com/OmkarMadchetti5758/api-detective/actions/workflows/ci.yml/badge.svg)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

## Features

- Live request capture inside a custom DevTools tab
- Request details: Overview, Headers, Payload, Response, Timing
- JSON explorer: collapsible tree, syntax colors, search, copy any value
- Filters: method, status group, URL search
- Response analyzer: failed requests, empty or malformed JSON, slow and large responses, plain-English HTTP error explanations
- Export to JSON or HAR (importable in Chrome's Network tab)
- Resizable layout, keyboard navigation, saved filters
- API docs generator: turns captured requests into a Markdown document (endpoints, parameters, example responses)
- Schema detection: generate a TypeScript interface or JSON Schema from any JSON response (and from many responses merged, in the generated docs)
- Performance insights: slowest requests (and where the time went), slowest endpoints, largest responses, repeated GET requests, uncompressed text responses and a per-host summary

## Privacy and security

- Everything is processed locally. There is no backend and no network calls.
- Authorization headers, cookies, and token/password-like fields are **redacted at capture time**, before they are displayed or exported.
- Recording can be paused, and captured data can be cleared at any time.
- The only permission requested is `storage`, used to save your filter settings. Captured requests are never saved to disk.

> Redaction is based on header and key names. Secrets hidden inside ordinary-looking values will not be detected. Review exports before sharing them.

## Screenshots

![Main panel](docs/panel.png)
![JSON explorer](docs/json-tree.png)
![API Filters](docs/filters.png)
![API timing](docs/timing.png)
![Headers panel](docs/headers.png)
![Same API difference](docs/diff.png)
![Downloadable .md file](docs/docs.png)
![Response Schema view](docs/schemaView.png)
![API insights](docs/insights.png)

## Install from a release (no build needed)

1. Download `api-detective-vX.Y.Z.zip` from the [Releases](../../releases) page.
2. Unzip it into a folder.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Click **Load unpacked** and select the unzipped folder.
5. Open DevTools (F12) and click the **API Detective** tab.

## Install (development)

Requirements: Node.js 18 or newer, Google Chrome.

```bash
git clone https://github.com/OmkarMadchetti5758/api-detective.git
cd api-detective
npm install
npm run build
```

1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked** and select the `dist` folder
4. Open any website, press **F12**, and click the **API Detective** tab
5. Reload the page to start capturing

During development, run `npm run build -- --watch`. After each rebuild, click the
reload icon on the extension card and reopen DevTools.

## Scripts

| Command | What it does |
|---|---|
| `npm run build` | Type-check and build into `dist/` |
| `npm test` | Run unit tests (Vitest) |

## Tech stack

React, TypeScript, Vite, Tailwind CSS, Zustand, Chrome Manifest V3, Vitest.

## Project structure

```
src/
  devtools/    Registers the DevTools panel
  panel/       React UI (list, details, tabs, filters)
  utils/       Redactor, parser, analyzer, filters, export, settings
public/        manifest.json and icons
```

## How it works

1. `devtools.html` registers the panel when DevTools opens.
2. `chrome.devtools.network.onRequestFinished` delivers each request.
3. The parser redacts sensitive data and stores a clean copy in a Zustand store.
4. Response bodies are read lazily (small JSON/text is read immediately), then redacted.

## Known limitations

- Captures only while DevTools is open.
- Chrome may drop response bodies after navigation, so some bodies show as unavailable.
- Bodies over 1 MB are truncated; binary bodies are not shown.
- Redaction is name-based.

## Roadmap

- Response comparison
- JSON schema detection and API documentation generation
- Performance insights
- AI-powered error explanations (would require an optional backend)

## License

MIT