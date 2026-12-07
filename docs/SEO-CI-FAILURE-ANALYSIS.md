# SEO and Lighthouse CI failure analysis

**Reviewed at:** 2026-12-04  
**Reviewed PR head:** `2f4d198ae9ce721634be8b0e8353c346b81dcb8b`  
**SEO workflow:** [Run 47322323872](https://github.com/iranpsc/Metaverse-Rang-Front-NextJS/actions/runs/47322323872)  
**Lighthouse workflow:** [Run 47322323808](https://github.com/iranpsc/Metaverse-Rang-Front-NextJS/actions/runs/47322323808)

This document records the actual CI evidence and separates test-harness defects from application/runtime defects. It is not a waiver of SEO, accessibility, or performance requirements.

## 1. SEO crawl result

The Playwright artifact `phase-1-results/static-crawl-summary.json` reports:

- Expected pages: **329** (47 route patterns × 7 active locales).
- Successfully crawled and schema-validated pages: **321**.
- JSON-LD scripts inspected: **585**.
- Primary page-crawl failures: **8**.
- Additional schema-validation failures: **8**. These are downstream coverage failures because the affected pages were not successfully crawled; they are not eight additional independent application defects.

### Primary failures

| Locale | Route | Failure |
| --- | --- | --- |
| ar | `/ar/calendar` | Document title remained empty |
| zh | `/zh/calendar` | Document title remained empty |
| en | `/en/calendar` | Meta description remained empty |
| ja | `/ja/calendar` | Document title remained empty |
| fa | `/fa/calendar` | Document title remained empty |
| ru | `/ru/calendar` | Document title remained empty |
| tr | `/tr/calendar` | Document title remained empty |
| ar | `/ar/education/category/general/basics` | Meta description locator timed out |

All seven translation dictionary URLs were independently fetched and validated as JSON by the crawl. The crawl also recorded a server-side timeout while fetching `https://admin.metarang.com/api/translations?active=true`.

## 2. Test-harness defect corrected

In `tests/e2e/crawl.spec.ts`, the description assertion first polled until a non-empty `meta[name="description"]` value was found, then queried the same locator a second time. With streamed metadata and hydration, that second query could race with DOM changes and fail even after the poll had succeeded.

The test now captures and retains the exact description value that satisfies the poll. This removes the redundant second lookup; it does **not** skip the assertion, accept an empty description, or suppress a genuine missing-description failure.

Change: commit `02c9cdae6ec979d551162b59a858290f620d55bd`.

The next CI run must confirm whether the Arabic education failure disappears. If the poll itself still times out, that is a real missing/unavailable metadata result and must be investigated in the page implementation or its data dependency.

## 3. Application/runtime issue requiring follow-up

The translation service implementation in `src/components/utils/actions.js` currently gives the active-language metadata request a **4-second per-attempt timeout**, retries transient failures twice, and applies a **60-second fallback cooldown** after failure. The SEO build intentionally uses the production Admin translation endpoint, and the standalone app must consume the same seven active locales.

The run contains a server-side timeout for that endpoint while the independent crawl request successfully discovered seven locales and validated all seven dictionary files. This is evidence of a runtime request reliability/timeout mismatch, not evidence that the dictionaries are missing.

The calendar page's `generateMetadata` has localized fallback title/description values, but its catch branch also marks the page `noindex`. The layout requires the requested locale to exist in the active-language response and its dictionary to load. Therefore, a transient failure of the active-language API can affect rendering/metadata even when the locale dictionary itself is reachable.

**Do not solve this by reducing the locale matrix, substituting English for other locales, suppressing the crawl failures, or making failed pages indexable with fabricated metadata.** The application-side fix should preserve the production active-language source of truth and all seven locales, use bounded retry/timeout behavior appropriate for the real endpoint, and retain a safe non-indexable error state when the page cannot be rendered correctly. This run alone does not establish that the Admin API is persistently unavailable; verify the endpoint's latency and repeatability before changing production timeout policy.

## 4. Lighthouse result

The Lighthouse job completed all **120 audits** and exported all reports, but the assertion step failed. This is not a runner, Node, Chromium-installation, or report-upload failure.

Current gates in `.lighthouserc.cjs` require:
- Performance >= 0.95
- Accessibility = 1.00
- Best Practices = 1.00
- SEO = 1.00

Report analysis (120 reports):

| Category | Lowest score | Average score |
| --- | ---: | ---: |
| Performance | 0.64 | 0.907 |
| Accessibility | 0.77 | 0.955 |
| Best Practices | 0.92 | 0.982 |
| SEO | 0.82 | 0.987 |

Repeated failing audits include:

- Accessibility: `color-contrast` (88 report occurrences), `label-content-name-mismatch` (45), `landmark-one-main` (12), `document-title` (6), and `button-name` (2).
- Best Practices: `errors-in-console` (40), `image-aspect-ratio` (14), and `valid-source-maps` (4).
- SEO: `meta-description` (12) and `document-title` (6), overlapping the affected route metadata.

The logs also show a desktop CLS value of approximately **0.378** on `/en/education/category/general/basics/1`, above the advisory threshold of 0.1.

These are Lighthouse findings against the rendered application. Do not lower the score gates to force a green workflow, and do not mark accessibility findings as passed without correcting or explicitly documenting the specific audit and its evidence. In particular, color contrast and accessible-name mismatches are user-facing accessibility concerns, not merely CI noise.

## 5. Schema validation result

The same CI run completed the schema checks successfully:

- Offline Schema.org validation: **367 payloads, 0 failures, 0 errors, 0 warnings** (bundled vocabulary 30.0).
- Schema Beacon: passed with the configured `fail-on: high` policy.
- Schema Beacon emitted **57 low-severity recommendations**. They remain visible in the report and are not Schema.org syntax errors.

This result does not cancel the SEO crawl failure: the schema tools validate the payloads they receive, while the crawl separately enforces successful page rendering and metadata across all active locales.

## 6. Acceptance criteria for the next run

1. The SEO crawl must cover all 329 URLs and finish with zero page-crawl or derived schema-coverage failures.
2. All seven active production locales must remain in the test; no silent locale substitution or skipping.
3. The test's description polling fix must pass without weakening the non-empty metadata assertion.
4. Calendar metadata must be present on every locale route; any translation API outage must be handled safely and transparently.
5. Schema.org validation and Schema Beacon must remain green under their existing policies.
6. Lighthouse thresholds must remain unchanged until the reported accessibility, best-practice, SEO, and performance findings are assessed and resolved or explicitly dispositioned with evidence.
7. Do not merge this PR into `dev` until the new CI results are reviewed and the user explicitly authorizes merging.
