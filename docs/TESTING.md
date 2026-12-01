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
| `npm run test:schema` | Run focused Vitest checks for every registered schema template, route-manifest references, localized route matching, indexability, SSR output, safe serialization, and Google feature eligibility policy |
| `npm run test:schema:google` | Run only the Google structured-data feature mapping, nested graph detection, and retired-feature policy tests |
| `npm run test:schema:e2e` | Run the locale-aware browser validation against the standalone Next.js server and report Google feature candidates from rendered HTML |

The schema E2E test reads JSON-LD from the completed server response HTML for every active mock locale and every indexable manifest route. It parses every script, verifies that its schema is declared for that route, validates required fields/types with the central registry, and inventories only types mapped to documented Google Search features. Nested `@graph` nodes are inspected as well.

The E2E run writes `playwright-report/google-rich-results-candidates.json` and `playwright-report/google-rich-results-candidates.md`. These are local/mock-backed candidate inventories, not official Google test results. CI uploads them with the Playwright artifact.

### Offline Schema.org vocabulary validation (required in PR CI)

The schema workflow runs `npm run test:schema:offline` after the browser E2E test. It validates every distinct JSON-LD payload captured from all active mock locales and indexable route patterns using `@schemaorg-rs/wasm`.

- Engine: Rust/WebAssembly validator, executed locally by Node.js
- Mode: `baseline` (Schema.org vocabulary/graph validation only; Google rich-result eligibility is deliberately evaluated separately)
- Vocabulary bundled by package `@schemaorg-rs/wasm@0.3.0`: Schema.org 30.0
- Input artifact: `playwright-report/schemaorg-input.json`
- Reports: `playwright-report/schemaorg-validation-report.json` and `.md`
- CI integration: required step inside the JSON-LD test job in `.github/workflows/isolated-tests.yml`.

No API key, external validation endpoint, network request, account, or post-deploy URL is required. The validator package is a development dependency and currently declares zero runtime dependencies. Validation errors and extraction failures fail CI; warnings are retained in the report for review.

**Version limitation:** the published WASM package currently bundles Schema.org vocabulary 30.0, while the upstream Schema.org release reviewed for this change is 30.1. The report records the actual bundled version. Review the package's release/vocabulary version before upgrading or claiming parity with the latest upstream vocabulary.

The `schemaorg-rs` Google profile is not used as a CI gate because it currently elevates recommended Article properties and example PostalAddress fields (including `postalCode`) to mandatory checks, which differs from Google's published documentation. Google's Article documentation states there are no required Article properties; LocalBusiness requires the business `name` and `address`, while recommending that publishers include as many address details as possible. The baseline validator therefore reports Schema.org vocabulary/graph validity only. The separate schema-beacon action provides third-party Google-oriented checks, but neither tool is Google's Rich Results Test or the official Schema.org Validator.

### schema-beacon Google rich-result checks (required in PR CI)

After the schema E2E and `schemaorg-rs` Schema.org baseline check, CI runs the pinned `MrLouisWright/schema-beacon` GitHub Action over one synthetic HTML file per distinct captured JSON-LD payload.

- Input: `playwright-report/schema-beacon-input/`
- Route mapping: `playwright-report/schema-beacon-input-manifest.json`
- JSON report: `playwright-report/schema-beacon-report.json`
- Configuration: `.schema-beacon.json`
- Blocking threshold: `high`; missing required fields and malformed JSON-LD fail CI. Lower-severity recommendations are reported but do not fail the job.
- No npm package token or external validation API is required; the action runs its bundled CLI.

The generated HTML contains the exact captured JSON-LD graph but not the full rendered page body. This check is an offline third-party rule engine, not Google's official Rich Results Test. Google-specific content policies, visibility, crawlability, and real production data still require post-deployment inspection. See [JSON-LD Google validation](./JSON-LD-GOOGLE-VALIDATION.md).

Google does not publish a supported public API for running the Rich Results Test as a deterministic CI check. The automated tests must not be described as the official Google validator. After deployment, follow [the full Google validation procedure](./JSON-LD-GOOGLE-VALIDATION.md) and test representative publicly accessible URLs with Google Rich Results Test and Schema.org Validator.
