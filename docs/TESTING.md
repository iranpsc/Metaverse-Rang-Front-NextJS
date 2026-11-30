# Testing guide

This repository uses Vitest, React Testing Library, MSW, and Playwright.

## Prerequisites

- Node.js 22 or newer (the repository declares `engines.node: >=22.0.0`; `.nvmrc` is set to `22`)
- npm dependencies installed with `npm ci`
- Chromium installed for browser tests: `npm run test:e2e:install`

For isolated local setup, copy `.env.example` to `.env.local`. Keep real production credentials out of local test environments.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run test:unit` | Run the complete Vitest suite |
| `npm run test:unit:watch` | Run Vitest in watch mode |
| `npm run test:integration` | Run Vitest tests under `src/app`, `src/components`, and `src/test` (API route tests, utility integration tests, MSW API contracts, and available RTL tests) |
| `npm run test:e2e` | Run Playwright browser tests |
| `npm run test:seo` | Run tests tagged `@seo`, including the locale-aware route crawl |
| `npm run test:crawl` | Run the translation-aware public route crawl directly |
| `npm run test:security` | Run tests tagged `@security` |
| `npm run test:e2e:ui` | Open the Playwright UI runner |

## Integration suite scope

The integration command explicitly includes `src/test`, so the MSW contract suite is not accidentally omitted. It also includes `src/components` for component and utility tests and `src/app` for route-handler tests. The documented Go API inventory is checked against the executable contract list on every integration run. A green contract suite proves the 44 scoped Go API contracts have success and deterministic 503 scenarios; it does not claim that every `use client` component in the repository has an individual RTL test.

## Isolation behavior

By default, Playwright starts two dedicated local processes: a deterministic mock API on `127.0.0.1:9999` and the Next.js development server on `127.0.0.1:5175`. It never reuses an already-running process, because that process could have inherited real API credentials or production endpoints.

The mock API serves the language list, local `fa`/`en`/`ar` dictionaries, the home-page API endpoints, and empty PostgREST responses for the `news` and `articles` tables. In E2E mode, both public API base URLs and the Supabase URL are explicitly redirected to the local mock server; all credentials are dummy values. The Next.js image optimizer is disabled only in E2E mode, and the browser test aborts every request outside loopback/data/blob URLs. No Go service, Supabase project, production API, CDN, or production credentials are required.

Unknown mock routes return HTTP 404 instead of silently forwarding requests elsewhere. This makes missing fixtures visible during test runs.

To test an already-running instance, set `PLAYWRIGHT_BASE_URL` explicitly. This opt-in mode bypasses the managed local servers and is not an isolated test run; only use it when the target instance is itself a disposable test environment.

## Current scope and limitations

The isolated `test:e2e` suite verifies the root locale redirect, public robots file, web manifest, and that the public manifest does not disclose internal environment-variable names. The separate translation-aware SEO crawl exercises the configured public route inventory across active languages and now validates JSON-LD in the initial HTML. These suites are not a visual regression suite, accessibility audit, or comprehensive security assessment.

API route tests currently live under `src/app` and use the existing Vitest/MSW setup. Add future integration tests there or introduce a dedicated test project when their runtime requirements differ.


## JSON-LD schema validation

| Command | Purpose |
| --- | --- |
| `npm run test:schema` | Run focused Vitest checks for every registered schema template, route-manifest references, localized route matching, indexability, SSR output, JSON parsing, and safe script serialization |
| `npm run test:schema:e2e` | Run the locale-aware public-route crawl with JSON-LD validation enabled |

The E2E crawl reads JSON-LD directly from each page's initial HTTP response HTML. It parses every script, verifies that its schema type is declared for that route, and validates required fields and field types using the central registry. It also checks that each indexable route emits its declared non-optional schemas. The `item-list` schema is optional when a page has no list entries.

`test:schema:e2e` uses `playwright.translation.config.ts` and the same translation/API setup as the full SEO crawl. The `test:seo` suite also runs this crawl, so CI validates rendered JSON-LD when the SEO job runs.

These automated checks cover the project's schema contracts and Google rich-result requirements encoded in the registry; they do not replace Google's live Rich Results Test. Run that tool against deployed, publicly accessible URLs after the branch is deployed.
