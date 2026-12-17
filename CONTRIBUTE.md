# Contributing to the Volunteer Manager

This guide covers setting up a local development environment, running the test suites, cutting
releases, and deploying the AnimeCon Volunteer Manager.

Please note that while this repository is open source, we are not currently interested in
contributions that branch away from AnimeCon's approach to running its events. That said, we are
always happy to discuss ideas, use cases, and solutions in
[GitHub Issues](https://github.com/AnimeNL/volunteer-manager/issues).

## Getting Started

### Checking out the repository

This project requires Node.js `>=26.0.0`. The `@AnimeNL/volunteer-manager-timeline` package is an
optional private dependency fetched over Git from GitHub: if you do not have access, `npm install`,
`npm ci` and `npm run build` will still succeed and the calendar/timeline views will degrade
gracefully. Talk to one of the maintainers of this repository if you need access to the timeline
package, and ensure your local Git configuration (SSH key or personal access token) can clone
private `AnimeNL` repositories before running `npm install`.

### Compilation and building

Developing the AnimeCon Volunteer Manager follows Next.js' best practices. The following commands
are available for building and inspecting the project:

```bash
$ npm run build                      # Production Next.js build
$ npm run build-with-bundle-analyzer # Production build with bundle size analysis
$ npm run sync-db                    # Regenerate ts-sql-query table definitions from MySQL/MariaDB
```

It is recommended to run `build`, `lint` and `test` prior to committing a change.

### Local development environment

To run the local server, copy [`.env.development.sample`](.env.development.sample) to
`.env.development` and fill in your MySQL (or MariaDB) connection details and application
secrets. `APP_SEALED_TOKEN_KEYS_*` sealing keys and `APP_ENCRYPTED_COLUMN_KEYS_*` key rings
(comma-separated `version:secret` entries) each require secrets of at least 32 characters.

```bash
$ npm run dev                 # Local dev server with Turbopack and hot reload
$ npm run dev-with-scheduler  # Local dev server with the background scheduler enabled
```

### Deployment

Deployment of the AnimeCon Volunteer Manager happens via a multi-stage standalone Next.js Docker
image defined in our [Dockerfile](Dockerfile). The container serves the application on port
`3000`, exposes a `/statusz` health check endpoint (used by
[`scripts/healthcheck.mjs`](scripts/healthcheck.mjs)), and requires runtime environment variables
matching [`.env.production.sample`](.env.production.sample).

- **Build-time vs. runtime configuration**: All `APP_*` secrets (database credentials, token
  sealing keys, encryption keys) and `SOURCE_COMMIT` are strictly runtime-only and injected when
  the container starts. Only `GH_TOKEN` (optional, for the private timeline package),
  `NEXT_PUBLIC_MUI_LICENSE_KEY`, and `APP_ANALYTICS` are read during the image build.
- **BuildKit secrets**: The Dockerfile uses Docker BuildKit secrets (Coolify's *Use Build Secrets*
  option) so `GH_TOKEN` is mounted ephemerally during `npm ci` without entering image layers or
  cache keys. Local builds work out of the box without any secrets by falling back to the timeline
  proxy, or you can pass `GH_TOKEN` as a BuildKit secret:

```bash
$ docker build --secret id=GH_TOKEN,env=GH_TOKEN -t volunteer-manager .
```

## Testing

### Linting

We use [Biome](https://biomejs.dev/) for linting, formatting, and cognitive complexity checks:

```bash
$ npm run lint      # Check all files
$ npm run lint:fix  # Auto-fix safe lint issues
```

### Integration tests ("e2e")

End-to-end integration tests live in [`e2e/`](e2e/) and run with
[Playwright](https://playwright.dev/) against a real browser and database:

```bash
$ npm run test:e2e
```

Before Playwright starts, [`e2e/fixtures/DatabaseSchema.ts`](e2e/fixtures/DatabaseSchema.ts)
automatically provisions and synchronises a disposable MySQL/MariaDB database from
[`ts-sql.scheme.yaml`](ts-sql.scheme.yaml) using credentials from `.env.e2e` (if present) or
`.env.development`. The target database defaults to `anime_e2e` (overridable via
`APP_E2E_DATABASE_NAME`) and must end in `_e2e` as a safety guard against touching development or
production data.

Playwright launches an isolated Next.js server on port `3001` (`E2E_PORT`) with its own `.next-e2e`
build directory and the background scheduler disabled, then executes tests sequentially in Chromium
using your locally installed Chrome channel (`PLAYWRIGHT_BROWSER_CHANNEL`, defaulting to `chrome`).
Traces and screenshots are captured automatically on failure under `e2e/results/` and HTML reports
are written to `e2e/reports/`.

### Unit tests

We use [Vitest](https://vitest.dev/) for unit and component tests across both `node` (server-side
logic) and `jsdom` (React Testing Library) environments. Adding unit tests is cheap and fast, and
should be the default for anything involving non-trivial logic.

```bash
$ npm run test        # Run the full suite once
$ npm run test:watch  # Run in watch mode during development
```

## Releases

The process for major version releases is arbitrary and undefined, though we generally release twice
per year.

Between major versions, the Volunteer Manager cuts weekly minor releases (`v<major>.<minor>.0`),
where `<minor>` reflects the number of full weeks elapsed since the corresponding `v<major>.0.0`
release tag. Every minor release goes through a full verification pass on a clean working tree
before the version is bumped:

1. Production compilation and TypeScript type-checking (`next build` + `tsc`).
2. Linting (`npm run lint`).
3. Unit and component tests (`npm run test`).
4. End-to-end integration tests (`npm run test:e2e`).

Once every check passes, `package.json` and `package-lock.json` are bumped to `<major>.<minor>.0`,
committed along with the recorded build, lint, and test statistics, and tagged with an annotated
`v<major>.<minor>.0` Git tag.

## Debugging

### TypeScript performance tracing

Our project relies heavily on TypeScript for typing, and type-checking can become a bottleneck when
complex or recursive types are introduced. The
[TypeScript Performance](https://github.com/microsoft/TypeScript/wiki/Performance) page contains a
wealth of information on how to debug this. Tracing can be generated as follows:

```bash
$ npx tsc -p ./tsconfig.json --generateTrace trace
```

The generated `trace.json` file in `trace/` can be inspected with
[Perfetto](https://ui.perfetto.dev/#!/viewer) (anything over 100ms is worth investigating), or
summarised with [@typescript/analyze-trace](https://www.npmjs.com/package/@typescript/analyze-trace):

```bash
$ npx --yes @typescript/analyze-trace trace
```
