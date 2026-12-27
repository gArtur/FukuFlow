# Development

## Prerequisites

- Node.js 24 or higher
- npm

## Installation

```bash
# Clone the repository
git clone https://github.com/gArtur/FukuFlow.git
cd FukuFlow

# Install frontend dependencies
npm ci

# Install backend dependencies
npm ci --prefix server
npm run check:dependencies
```

## Running the application

**Quick Start (Recommended for Development):**

```bash
# Start both frontend and backend simultaneously
npm run dev:all
```
This will start the backend on `http://localhost:3001` and the frontend on `http://localhost:5173`.

**Manual Control:**

**1. Start the Backend Server:**

```bash
npm run dev:server
```

The server runs on `http://localhost:3001`

**2. Start the Frontend (in a new terminal):**

```bash
npm run dev
```

The app opens at `http://localhost:5173`

## Testing

#### Unit Tests (Frontend)
```bash
npm test
```
Runs Vitest against React components, hooks, and utility functions. No server required.

#### Unit & Integration Tests (Backend)
```bash
npm run test:server
```
Runs Vitest + Supertest against an in-memory SQLite database. No external dependencies required.

#### E2E Tests (Playwright)
Playwright drives a real Chromium browser against a live dev server using an isolated test database.

**Prerequisites** (first time only):
```bash
npx playwright install chromium
```

**Run headless (CI-style):**
```bash
npm run test:e2e
```

**Run with browser visible:**
```bash
npm run test:e2e:headed
```

**Interactive UI mode (step through tests):**
```bash
npm run test:e2e:ui
```

**Debug a single test:**
```bash
npm run test:e2e:debug
```

**View HTML report after a run:**
```bash
npx playwright show-report e2e/playwright-report/3001-5173
```

The E2E suite starts both the backend (port 3001) and the Vite dev server (port 5173) automatically via `webServer` in [`playwright.config.ts`](../playwright.config.ts). Tests use a dedicated database, auth state and report named by the port pair. Set `E2E_API_PORT` and `E2E_WEB_PORT` to unused ports when the development app is already running. Tests always start their own servers.

## Building for production
#### Web Build
```bash
npm run build
```
The build output is in the `dist/` folder.

#### Standalone Executable (.exe)
To package the application as a single portable executable file (server + frontend bundled):

```bash
npm run build:full
```
This command will:
1. Generate the tray icon (`server/logo.ico`)
2. Build the React frontend (`dist/`)
3. Package the Node.js server and dependencies using `pkg`
4. Patch the executable to run without a console window

The output is `fukuflow.exe` in the `dist-exe/` folder.

**Running the Executable:**
- Double-click `fukuflow.exe` to start the server
- The application runs in the background with a **System Tray icon** (gold "F")
- Right-click the tray icon to:
  - **Open FukuFlow** - Launch in browser
  - **Run at Startup** - Toggle Windows auto-start
  - **Exit** - Stop the server
- Data is stored in `%APPDATA%\FukuFlow\wealth.db`

**Note on Windows:** The bundled Node.js 24 runtime includes SQLite, so no separate database native binding is needed.


## Generating sample data

Use a dedicated test database via `DATABASE_PATH` before running the sample-data scripts. The generator replaces sample people with matching names.

```bash
node scripts/generate_sample_data.cjs
```

This will create 3 household members (Alice, Bob, Charlie) with randomized monthly history (purchase dates between six months and 15 years ago) for various assets including Stocks, Crypto, Real Estate, and Bonds.

## Clearing sample data

To remove the generated sample users and their data:

```bash
node scripts/clear_sample_data.cjs
```


## Project Structure

```
FukuFlow/
├── server/
│   ├── index.js          # Express server entry point
│   ├── db.js             # Database initialization
│   ├── database.js       # Built-in SQLite connection and migrations
│   ├── routes/           # API route handlers
│   │   ├── assets.js     # Asset CRUD operations
│   │   ├── persons.js    # Person management
│   │   ├── categories.js # Category management
│   │   ├── snapshots.js  # Snapshot operations
│   │   ├── settings.js   # App settings
│   │   └── backup.js     # Backup & restore
│   ├── middleware/       # Auth middleware
│   ├── tests/            # Backend integration tests
│   └── db/wealth.db      # SQLite database (auto-created)
├── src/
│   ├── components/       # React components
│   │   ├── heatmap/      # Heatmap sub-components
│   │   ├── settings/     # Settings sub-components
│   │   └── ...           # Dashboard, Charts, Modals
│   ├── contexts/         # React contexts (Auth, Settings, Privacy)
│   ├── hooks/            # Custom hooks (usePortfolio, usePersons, ...)
│   ├── lib/              # API client
│   ├── styles/           # Modular CSS files and themes
│   ├── types/            # TypeScript definitions
│   ├── utils/            # Utility functions (performance, heatmap, ...)
│   └── App.tsx           # Main application
├── e2e/                  # Playwright E2E tests
├── scripts/              # Sample data generation scripts
├── .github/              # CI workflow and PR template
├── package.json
└── README.md
```

## Continuous integration

This project uses GitHub Actions for CI/CD:
- **Triggers**: Pull requests to `main`, pushes to `main`, and version tags (`v*.*.*`).
- **Checks**: Linting (ESLint), Formatting (Prettier), Type Checking (TypeScript), Frontend unit tests (Vitest), Backend integration tests (Vitest + Supertest).
- **Artifacts**: Builds a Docker image on every run and pushes it to **GitHub Container Registry (GHCR)** (`ghcr.io/<owner>/fukuflow`) on pushes to `main` and on version tags. Pushes to `main` publish `:edge` (plus `:sha-<short>`); a `v*.*.*` tag publishes the matching semver tags and moves `:latest` to that release (see [installation and updates](installation.md)). Pushed images carry SBOM and build-provenance attestations.
- **Image retention**: A weekly scheduled workflow prunes untagged manifests and old `:sha-<short>` builds from GHCR; `:latest`, `:edge`, and semver tags are never deleted.

## Refresh README screenshots

Build with the relative production API URL, install Chromium once, then run the capture script. The script starts a temporary local server with a uniquely named SQLite database (under the ignored `server/db` directory), creates fictional data, and overwrites the screenshots and social preview under `assets/readme`. The isolated database is removed when the capture completes.

```bash
npx playwright install chromium
VITE_API_URL=/api npm run build
node scripts/capture_readme_screenshots.cjs
```

PowerShell: use `$env:VITE_API_URL = "/api"` on its own line before `npm run build`.
