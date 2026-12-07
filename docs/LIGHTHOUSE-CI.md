# Lighthouse CI — Issue #126

## Scope and coverage

The accepted Issue #126 execution scope is based on the central JSON-LD route manifest:

- Every indexable page archetype in `src/schemas/json-ld/index.manifest.json` (currently 30 of 32 route patterns; `/admin` and `/news/admin` are excluded).
- Two representative locales: `fa` (RTL) and `en` (LTR).
- Both Lighthouse device profiles: mobile and desktop.
- Current matrix: **30 archetypes × 2 locales × 2 profiles = 120 Lighthouse audits**.

The concrete sample URL for each dynamic route is backed by the fixtures already used by the Playwright public-route crawl. The matrix generator fails if an indexable route is added/removed without updating its representative sample, or if a non-indexable route is included. This keeps the Lighthouse coverage aligned with the route manifest rather than maintaining an unverified list of URLs.

## Quality gates

The CI gates follow the thresholds confirmed in the Issue #126 discussion:

| Lighthouse category | Minimum score | CI behavior |
| --- | ---: | --- |
| Performance | 95 | Fail below 95 |
| Accessibility | 100 | Fail below 100 |
| Best Practices | 100 | Fail below 100 |
| SEO | 100 | Fail below 100 |

The run also reports lab metrics and emits warnings for these initial budgets:

| Metric | Warning threshold |
| --- | ---: |
| First Contentful Paint (FCP) | 1,800 ms |
| Largest Contentful Paint (LCP) | 2,500 ms |
| Total Blocking Time (TBT) | 200 ms |
| Cumulative Layout Shift (CLS) | 0.1 |

**TTI clarification:** Time to Interactive (TTI) was removed from Lighthouse in version 10 because it was overly sensitive to outlier requests and long tasks. The pipeline therefore reports Total Blocking Time (TBT) as the lab-based main-thread responsiveness diagnostic instead. Interaction to Next Paint (INP) is a field metric and cannot be established reliably by a single Lighthouse lab run.

The original 300 ms FCP/TTI wording is not used as a Lighthouse gate: TTI is no longer available, and 300 ms is not a defensible FCP budget for an emulated mobile browser. The agreed category thresholds above are the blocking quality gates; the metric budgets are initially warnings so the first baseline can be measured without silently changing product code.

## Commands

Run the Lighthouse route matrix and both device profiles:

```bash
npm run test:lighthouse
```

The command:
1. Reads the JSON-LD route manifest and validates all 30 indexable route samples.
2. Collects Lighthouse CI reports for mobile.
3. Collects desktop reports additively, preserving mobile results.
4. Applies the four category score gates.
5. Writes HTML and JSON reports locally without uploading page data to a public report service.

Lighthouse runs in its own **Lighthouse Performance Tests** GitHub Actions workflow (`.github/workflows/lighthouse-performance.yml`), separate from the Isolated Test Suite. It is triggered for pull requests targeting `dev` or `main`, and can also be started manually with `workflow_dispatch`.

The dedicated workflow provisions Node.js 22.19.0, installs dependencies and Chromium, starts the local mock application APIs, builds the standalone production app using the real translation Admin origin, and then runs the full matrix. It has a 120-minute job timeout and a 100-minute Lighthouse step timeout. The standard Unit/Integration/E2E/SEO/Schema workflow does not wait for Lighthouse and its result is not affected by Lighthouse timeouts.

## Artifacts

GitHub Actions uploads the `lighthouse-ci-reports` artifact containing:
- One HTML and JSON report per audited URL/profile.
- The LHCI manifest and raw collection data.
- `.lighthouseci/route-matrix.json`, which records the exact route-pattern/locale/profile coverage.

The artifact is retained for 14 days. The run summary reports the Lighthouse status separately from SEO and Schema.

## Boundaries

This phase measures and gates quality; it does not optimize the product. A Lighthouse failure must be reported with the affected route, locale, profile, category score and report artifact. Fixing existing UI, content, SEO, accessibility or performance defects remains a separate approved task, consistent with the Issue #126 scope boundaries.

## Official references

- [Lighthouse CI configuration and assertions](https://googlechrome.github.io/lighthouse-ci/docs/configuration.html)
- [Chrome for Developers: Time to Interactive and its removal from Lighthouse](https://developer.chrome.com/docs/lighthouse/performance/interactive)
